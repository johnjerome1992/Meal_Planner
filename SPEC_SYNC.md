# Addendum: Shared Online Version (Household Code, No Accounts)

> **What this is:** an addendum to `SPEC.md` and `SPEC_DISHES.md`. It moves the app's data from the browser (Dexie/IndexedDB) to a shared cloud database (**Supabase**) so you, your wife (and possibly other families) use **the same data** from any device, with **live updates**. Where this file and the older specs disagree, **this file wins**.
>
> **Access model (decided):** there are **no user accounts, emails or passwords**. Each browser silently signs in as an *anonymous user*. The first person **creates a household** and gets a secret **household code** (also usable as an **invite link**). Everyone else opens the link (or types the code) once per device. Only devices that know the code can see or change that household's data. Other families can create their own household; households never see each other's data.
>
> **How to use it:** put this file in the project root with the other specs. In Copilot Chat (Agent mode) attach **all three** spec files, then work through section 9 one phase at a time (prompt → approve commands → test → commit), exactly like before.

---

## 1. Goals and decisions

| Decision | Choice |
|---|---|
| Hosting | Frontend stays on **GitHub Pages**; data lives in **Supabase** (EU region, Frankfurt). One URL for everyone. |
| Access | Household code + anonymous sign-in. No emails or passwords. |
| Data security | Postgres **Row Level Security (RLS)**: a device can only touch rows of households it joined. |
| Live updates | Supabase **Realtime**; screens refetch when something changes. |
| Offline | **Online-first.** Offline you can still **view** the last loaded data; **editing offline is not supported** (a clear message is shown). |
| Conflicts | Last write wins per record. Cell saves are protected so another person's newly added dish is never deleted by accident (section 5.3). |
| Existing local data | None to migrate. The old Dexie data layer is replaced (Dexie stays only as a small read cache). |
| Backups | The free plan has no automatic backups, so **Export/Import JSON in Settings stays** and works against the cloud data. |

### Non-goals
- No email/password/social login, no per-person profiles, no roles or permissions inside a household (everyone in a household can do everything).
- No offline editing or sync queue.
- No notifications.

---

## 2. Architecture

```
Phone / Laptop browsers  (React app on GitHub Pages, same URL)
      │   anonymous session (JWT)  +  household code (join once)
      ▼
Supabase
  ├─ Auth: anonymous sign-ins
  ├─ Postgres: tables + RLS + a few SQL functions (RPC)
  └─ Realtime: change notifications per household
```

### 2.1 Principles
1. **The UI never talks to Supabase directly.** It still uses the repository interfaces; only the implementations change (`src/data/supabase/`).
2. **Never put the `service_role` key anywhere in the app or the repo.** The app uses only the **publishable (anon) key**, which is safe to expose *because* RLS protects the data.
3. **All access control lives in the database (RLS + RPC),** not in React code.
4. **Soft deletes everywhere** (already true): deletes are `UPDATE deleted = true`, so Realtime always delivers them and Undo keeps working.
5. **Pure logic in testable functions** (mappers, copy-week planning, cell merge), because the network parts can't be unit tested easily.

### 2.2 Households and the code
- A **household** has a random 12-character **join code** (alphabet without confusing characters, shown as `XXXX-XXXX-XXXX`).
- **Create:** `create_household()` makes the household, adds the caller as a member, creates default settings, and returns the code.
- **Join:** `join_household(code)` adds the caller as a member (wrong code → error after a short delay to slow guessing).
- **Rotate:** `rotate_join_code(household)` replaces the code (existing members keep access; the old code stops working). Use it if the code leaks.
- **Leave:** `leave_household(household)` removes this device's membership.
- **Limitation to know:** an anonymous session lives in the browser. If someone **clears browsing data or uses a new device**, they must enter the code again (keep it in your notes). Old, unused anonymous members remain in the list harmlessly.

### 2.3 Which settings are shared
| Setting | Where it lives |
|---|---|
| `weekStartsOn`, `locale` | Shared (household settings row) |
| `lastActivePlan` (Adults/Daughter) | Per device (`localStorage`), so you and your wife can look at different plans |
| Active household id | Per device (`localStorage`) |

---

## 3. Prerequisites (one-time, Windows)

- Everything from `SPEC.md` section 3 is already in place (Node, Git, VS Code, Copilot, repo).
- A free **Supabase account** (sign up with your GitHub account at supabase.com).
- Optional but recommended before sharing the URL widely: a free **Cloudflare account** (for Turnstile CAPTCHA, Phase S10).

---

## 4. Database (Supabase / Postgres)

Save this SQL as `supabase/schema.sql` in the repo (as a record of what you ran) and run it once in the Supabase **SQL Editor** (Phase S0). If the editor reports an error, copy the message to Copilot and ask it to fix the SQL.

```sql
-- =====================================================================
-- Family Meal Planner: cloud schema
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- Tables ----------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our household',
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table public.household_settings (
  household_id uuid primary key references public.households(id) on delete cascade,
  week_starts_on smallint not null default 1 check (week_starts_on in (0, 1)),
  locale text not null default 'en',
  updated_at timestamptz not null default now()
);

-- "Meals" = dishes in the UI
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  notes text,
  category text,
  suitable_for text[] not null default '{adults,daughter}',
  favorite boolean not null default false,
  ingredient_ids uuid[] not null default '{}',
  last_used_at text,
  use_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create unique index meals_name_unique on public.meals (household_id, lower(name)) where not deleted;

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  category text not null default 'Other',
  status text not null default 'in_stock' check (status in ('in_stock', 'low', 'out')),
  needs_to_buy boolean not null default false,
  quantity_note text,
  bought boolean not null default false,          -- shared tick on the To Buy list
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create unique index pantry_name_unique on public.pantry_items (household_id, lower(name)) where not deleted;

create table public.plan_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  week_start date not null,
  entry_date date not null,
  plan text not null check (plan in ('adults', 'daughter')),
  slot text not null check (slot in ('breakfast', 'lunch', 'snack', 'dinner')),
  meal_id uuid references public.meals(id) on delete set null,
  title text not null,
  details text,
  sort_order integer not null default 0,          -- PlanEntry.order in the app
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index plan_entries_week_idx on public.plan_entries (household_id, week_start, plan);
create index plan_entries_cell_idx on public.plan_entries (household_id, entry_date, plan, slot);

-- ---------- updated_at trigger (server time, avoids clock differences) ----------
create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger meals_updated before update on public.meals
  for each row execute function public.set_updated_at();
create trigger pantry_updated before update on public.pantry_items
  for each row execute function public.set_updated_at();
create trigger plan_entries_updated before update on public.plan_entries
  for each row execute function public.set_updated_at();
create trigger household_settings_updated before update on public.household_settings
  for each row execute function public.set_updated_at();

-- ---------- Membership helper (used by RLS) ----------
create function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = h and m.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;

-- ---------- Row Level Security ----------
alter table public.households          enable row level security;
alter table public.household_members   enable row level security;
alter table public.household_settings  enable row level security;
alter table public.meals               enable row level security;
alter table public.pantry_items        enable row level security;
alter table public.plan_entries        enable row level security;

-- No direct access for the anon role at all; anonymous USERS use the "authenticated" role.
revoke all on all tables in schema public from anon, authenticated;
grant select on public.households, public.household_members to authenticated;
grant select, insert, update, delete on
  public.household_settings, public.meals, public.pantry_items, public.plan_entries
  to authenticated;

create policy "members read household" on public.households
  for select to authenticated using (public.is_member(id));

create policy "members read members" on public.household_members
  for select to authenticated using (public.is_member(household_id));

create policy "members all settings" on public.household_settings
  for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

create policy "members all meals" on public.meals
  for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

create policy "members all pantry" on public.pantry_items
  for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

create policy "members all plan entries" on public.plan_entries
  for all to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));
-- (households and household_members have NO insert/update/delete policies: changes only via the functions below.)

-- ---------- Join code generator (internal) ----------
create function public.generate_join_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';  -- 32 symbols, no 0/O/1/I
  bytes bytea;
  code text;
  i int;
begin
  loop
    bytes := gen_random_bytes(12);
    code := '';
    for i in 0..11 loop
      code := code || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.households h where h.join_code = code);
  end loop;
  return code;
end $$;
revoke all on function public.generate_join_code() from public, anon, authenticated;

-- ---------- Household functions (RPC) ----------
create function public.create_household(p_name text default 'Our household')
returns table (out_household_id uuid, out_join_code text)
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_code text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  v_code := public.generate_join_code();
  insert into public.households (name, join_code)
    values (coalesce(nullif(trim(p_name), ''), 'Our household'), v_code)
    returning id into v_id;
  insert into public.household_members (household_id, user_id) values (v_id, auth.uid());
  insert into public.household_settings (household_id) values (v_id);
  return query select v_id, v_code;
end $$;

create function public.join_household(p_code text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_code text;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  v_code := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  select h.id into v_id from public.households h where h.join_code = v_code;
  if v_id is null then
    perform pg_sleep(1);                       -- slows down guessing
    raise exception 'invalid_code';
  end if;
  insert into public.household_members (household_id, user_id)
    values (v_id, auth.uid()) on conflict do nothing;
  return v_id;
end $$;

create function public.rotate_join_code(p_household uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not exists (
    select 1 from public.household_members m
    where m.household_id = p_household and m.user_id = auth.uid()
  ) then raise exception 'not_a_member'; end if;
  v_code := public.generate_join_code();
  update public.households set join_code = v_code where id = p_household;
  return v_code;
end $$;

create function public.leave_household(p_household uuid)
returns void
language sql security definer set search_path = public as $$
  delete from public.household_members
  where household_id = p_household and user_id = auth.uid();
$$;

revoke all on function public.create_household(text)  from public, anon;
revoke all on function public.join_household(text)    from public, anon;
revoke all on function public.rotate_join_code(uuid)  from public, anon;
revoke all on function public.leave_household(uuid)   from public, anon;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text)   to authenticated;
grant execute on function public.rotate_join_code(uuid) to authenticated;
grant execute on function public.leave_household(uuid)  to authenticated;

-- ---------- Atomic cell save (security INVOKER, so RLS applies) ----------
-- p_drafts: [{ "id": uuid|null, "title": text, "details": text|null, "meal_id": uuid|null }, ...]
-- p_known_ids: ids of entries the editor loaded. Only these may be soft-deleted, so a dish
--              added meanwhile by someone else is never removed by accident.
create function public.save_cell(
  p_household uuid, p_week_start date, p_date date, p_plan text, p_slot text,
  p_drafts jsonb, p_known_ids uuid[]
) returns setof public.plan_entries
language plpgsql security invoker set search_path = public as $$
declare
  d jsonb;
  idx int := 0;
  v_id uuid;
  keep_ids uuid[] := '{}';
begin
  for d in select jsonb_array_elements(coalesce(p_drafts, '[]'::jsonb)) loop
    v_id := coalesce(nullif(d->>'id', '')::uuid, gen_random_uuid());
    insert into public.plan_entries
      (id, household_id, week_start, entry_date, plan, slot, meal_id, title, details, sort_order, deleted)
    values
      (v_id, p_household, p_week_start, p_date, p_plan, p_slot,
       nullif(d->>'meal_id', '')::uuid, d->>'title', nullif(d->>'details', ''), idx, false)
    on conflict (id) do update set
      meal_id = excluded.meal_id, title = excluded.title, details = excluded.details,
      sort_order = excluded.sort_order, deleted = false
      where public.plan_entries.household_id = p_household;
    keep_ids := keep_ids || v_id;
    idx := idx + 1;
  end loop;

  update public.plan_entries set deleted = true
  where household_id = p_household and entry_date = p_date and plan = p_plan and slot = p_slot
    and deleted = false
    and id = any (coalesce(p_known_ids, '{}'))
    and not (id = any (keep_ids));

  return query
    select * from public.plan_entries
    where household_id = p_household and entry_date = p_date and plan = p_plan and slot = p_slot
      and deleted = false
    order by sort_order, created_at;
end $$;
revoke all on function public.save_cell(uuid, date, date, text, text, jsonb, uuid[]) from public, anon;
grant execute on function public.save_cell(uuid, date, date, text, text, jsonb, uuid[]) to authenticated;

-- ---------- Realtime ----------
alter publication supabase_realtime add table
  public.meals, public.pantry_items, public.plan_entries, public.household_settings;
```

### 4.1 Column mapping (code ↔ database)
The app keeps its camelCase names; the mapper layer converts.

| App field | Column |
|---|---|
| `Meal.suitableFor`, `ingredientIds`, `lastUsedAt`, `useCount` | `suitable_for`, `ingredient_ids`, `last_used_at`, `use_count` |
| `PantryItem.needsToBuy`, `quantityNote`, **new** `bought: boolean` | `needs_to_buy`, `quantity_note`, `bought` |
| `PlanEntry.weekStart`, `date`, `mealId`, `order` | `week_start`, `entry_date`, `meal_id`, `sort_order` |
| `createdAt`, `updatedAt`, `deleted` | `created_at`, `updated_at`, `deleted` |

Notes: dates stay `'YYYY-MM-DD'` strings in the app. IDs are still generated in the app with `crypto.randomUUID()`. The server sets `updated_at`; the app never sends it.

---

## 5. Application changes

### 5.1 Configuration and secrets
- Install `@supabase/supabase-js`.
- Environment variables (Vite): `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (in the Supabase dashboard this key may be labelled "publishable" or "anon"; either works with supabase-js).
- Local: `.env.local` (must be in `.gitignore`). Commit a `.env.example` with empty values.
- Deployed: GitHub repository **variables** passed to the build step (Phase S9).
- **Never** use or ask for the `service_role` / secret key in the app.

### 5.2 New and changed code (folders)

```
src/data/supabase/
  client.ts          # createClient (persistSession + autoRefreshToken)
  auth.ts            # ensureSession(): signInAnonymously() if there is no session
  household.ts       # createHousehold, joinHousehold, rotateCode, leaveHousehold, getMyHousehold
  mappers.ts         # row <-> model conversions (unit tested)
  mealRepo.ts  pantryRepo.ts  planRepo.ts  settingsRepo.ts
  realtime.ts        # subscribe(householdId) -> emits table changes
  changeBus.ts       # tiny event emitter: on(table, cb), emit(table)
  cache.ts           # read cache in the existing Dexie database (offline viewing)
src/lib/
  copyWeekPlan.ts    # pure function: what to insert/delete for "copy last week"
src/features/household/
  AuthGate.tsx  WelcomeScreen.tsx  JoinRoute.tsx  HouseholdSettings.tsx
```

### 5.3 Repositories (same interfaces as before, plus small changes)
- `PlanRepository.saveCell(date, plan, slot, drafts, knownIds)`: gets a new **`knownIds: string[]`** argument (ids of the entries the editor loaded). It calls the `save_cell` RPC. The cell editor passes the ids it loaded when it opened.
- `listCell`, `getWeek`, `upsertEntry`, `removeEntry`, `restoreEntries` use normal table queries filtered by `household_id`.
- `copyWeek`: uses the pure `planCopyWeek(sourceEntries, targetEntries, fromWeekStart, toWeekStart, mode)` which returns `{ toInsert, toDeleteIds }` (dates shifted by the calendar-day distance between the two week starts; `fill_empty` skips cells that already have dishes; `replace` deletes the target week's entries for that plan). The repo then does one bulk insert (and one bulk soft-delete). Unit test the pure function with the same cases the old Dexie tests covered.
- "Clear week": one `update ... set deleted = true` filtered by household, week and plan, returning the affected ids (for Undo).
- `MealRepository.findByName`: case-insensitive exact match (`ilike` with `%`, `_` and `\` escaped).
- **Duplicate names:** the unique indexes make a concurrent duplicate insert fail with Postgres error `23505`. On that error the repository fetches the existing record and returns/links it instead of failing (for dishes and pantry items).
- Lists are limited by Supabase to 1000 rows per request by default; that is plenty here, but page with `.range()` if a list could ever exceed it.
- Writes while the browser is offline throw an `OfflineError`; the UI shows a toast: "You're offline. Changes can't be saved right now."

### 5.4 Reading data, live updates and caching
- Replace the `useLiveQuery` hooks in `src/data/hooks.ts` with one generic hook:
  `useRemoteQuery(key, fetcher, tables)` returning `{ data, loading, error, stale, refetch }`.
  - It fetches on mount and whenever `changeBus` emits one of the listed `tables` (debounce about 150 ms).
  - After **every successful write** the repository emits that table on `changeBus` immediately (so your own screen updates at once), and Realtime later delivers other people's changes.
  - On every successful fetch, the result is stored in the Dexie `cache` table. If a fetch fails because the browser is offline, the hook returns the cached copy with `stale = true`.
- `realtime.ts`: one channel per household with `postgres_changes` listeners (`event: '*'`, `schema: 'public'`) for `meals`, `pantry_items`, `plan_entries`, `household_settings`, each filtered with `household_id=eq.<id>`. Each event calls `changeBus.emit(table)`.
- **Phones fall asleep:** on `visibilitychange` (page becomes visible) and on the browser `online` event, refetch everything (emit all tables) and re-subscribe if the channel is closed. This covers missed events.
- A small **status indicator** in the top bar: green dot "Live", amber "Reconnecting...", grey "Offline (read-only)".

### 5.5 Offline behavior (online-first)
- Offline: pages show the last cached data with a banner "Offline: showing last saved data. Editing is paused."
- All edit controls stay visible but show the offline toast when used (simplest) or are disabled.
- The app shell itself still loads offline (PWA from `SPEC.md`).

### 5.6 Joining, screens and flows

**App start (`AuthGate`)**
1. Make sure there is a session (`signInAnonymously()` if none). Show a short loading screen.
2. Look up the household memberships. If the device has one, store its id in `localStorage` and continue into the app. (One household per device in v1; if there are several, use the stored/first one.)
3. If there is none, show the **Welcome screen**.

**Welcome screen**
- Title "Welcome to Family Meal Planner".
- **Create a new household** (optional name field, default "Our household") → creates it → shows the code (`XXXX-XXXX-XXXX`), **Copy code**, **Copy invite link**, **Share** (Web Share API when available), and a **Continue** button. Tell the user to keep the code somewhere safe.
- **Join with a code**: a text field (accepts lowercase, spaces, dashes) and **Join**. Wrong code → friendly message "That code doesn't match a household" (the server already delays the reply a second).

**Invite link:** `https://<your-site>/#/join/<CODE>` (HashRouter route `/join/:code`). Opening it signs in anonymously, joins automatically, and goes to the Planner. Invalid code → Welcome screen with the join field and an error.

**Settings → Household (`HouseholdSettings`)**
- Household name, the **code** (with Copy), **Copy invite link**.
- **Generate a new code** (confirm: "The old code stops working. Devices already joined keep access.").
- **Leave this household** (confirm; returns to the Welcome screen).
- Connection status.

---

## 6. Business rules

1. **Cell save (dishes):** the editor passes the ids it loaded as `knownIds`. The server only deletes entries from that list that are missing in the draft, so dishes added meanwhile by someone else survive. After saving, the cell shows the merged result.
2. **Usage tracking** (`lastUsedAt`, `useCount`): unchanged rules; best effort if two people edit at the same moment.
3. **Shared To Buy ticks:** the tick on the To Buy page is now the shared field `bought` on the pantry item.
   - Ticking/unticking sets `bought`.
   - "Mark ticked as restocked" sets `status = in_stock`, `needsToBuy = false`, `bought = false` for ticked items.
   - "Clear all flags" sets `needsToBuy = false` and `bought = false`.
   - Whenever `needsToBuy` becomes `false` for any reason, `bought` is reset to `false`.
4. **Export/Import (JSON) in Settings** keeps its format, now reading from and writing to the cloud through the repositories. Import offers Replace (soft-deletes the household's current data first) or Merge, and shows a confirm that the change affects everyone in the household. Imported records get new ids where necessary and the current `household_id`.
5. **Join code format:** displayed as `XXXX-XXXX-XXXX`; accepted case-insensitively with or without dashes or spaces.

---

## 7. Security notes (read once)

- The public key plus RLS means a stranger can sign in anonymously but sees **nothing** until they know a valid household code; with 32^12 possible codes and a 1-second delay on every wrong guess, guessing is impractical.
- Anyone with the code has **full access** to that household's data, so share it like a Wi-Fi password. If it leaks: **Settings → Generate a new code**.
- Strangers can create their own empty households (this is what makes "others can use the app" possible). If that is ever abused, you can switch it off: in the SQL Editor run `revoke execute on function public.create_household(text) from authenticated;` and create households manually.
- Supabase recommends CAPTCHA for anonymous sign-ins (Phase S10) and rate-limits anonymous sign-ins per IP address.
- Keep using **Export** regularly: the free plan has no automatic backups.
- Free projects are **paused after about a week of very low activity**. If the app says it can't reach the server, open the Supabase dashboard and click **Restore** on the project.

---

## 8. Quality requirements

- `npm run build` and `npm test` pass at the end of every phase.
- Unit tests for: all mappers (both directions, including null/empty values and arrays), `planCopyWeek` (both modes, +7 day shifting, month/year boundaries), `parseJoinCode`/code formatting, and the offline-cache fallback logic of `useRemoteQuery` (with a mocked fetcher).
- No `service_role` key and no `.env.local` in Git (check with `git status` before every commit).
- Every table has RLS enabled (the Supabase Table Editor shows a shield/"RLS enabled" marker).
- Two browsers (normal + private window) can edit simultaneously and see each other's changes within a few seconds.
- Works on phone and laptop, no regressions in existing features (dishes, print, pantry, To Buy).

---

## 9. Implementation phases

**Routine (same as before):** Copilot Chat in **Agent mode** → attach `SPEC.md`, `SPEC_DISHES.md`, `SPEC_SYNC.md` → paste the prompt → approve commands → test → commit:
```powershell
git add .
git commit -m "Sync phase N done"
git push -u origin sync
```
Every prompt implicitly ends with: *"Follow .github/copilot-instructions.md. Run the build and tests, then give me a manual test checklist."*

**How to test "two devices" on one laptop:** open the app in a normal browser window and in a **private/incognito window** (or a second browser such as Edge and Chrome). Each has its own anonymous session, like two devices. Later, use your phone too.

### Phase S0: Supabase project and database (mostly you, no Copilot)
1. In a terminal: `git status` (must be clean), then `git checkout -b sync`.
2. Append to `.github/copilot-instructions.md`:
   ```markdown
   # Online sync (see SPEC_SYNC.md)
   - SPEC_SYNC.md overrides the other specs where they differ.
   - Data lives in Supabase. Use only the publishable (anon) key from env vars VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. NEVER use, ask for or commit the service_role/secret key, and never commit .env.local.
   - The UI must never call Supabase directly; use the repository interfaces and hooks.
   - All access control is done by RLS and the SQL functions in supabase/schema.sql. Do not weaken policies to make something work; tell me instead.
   - Never hard-delete rows; use the deleted flag.
   - Keep code identifiers (Meal, mealId, ...) as they are; the UI says "Dishes".
   ```
3. Create the project: supabase.com → **New project**. Choose a name (e.g. `family-meal-planner`), set a **database password** (save it in your password manager), and choose the region **Central EU (Frankfurt)**. Wait until it's ready.
4. **Enable anonymous sign-ins:** Dashboard → **Authentication** → **Sign In / Providers** (the label may vary) → find **Anonymous sign-ins** and switch it **on**, then save.
5. **Create the tables:** copy the SQL from section 4 into a new file `supabase/schema.sql` in your project (ask Copilot to create it if you like), then in the Dashboard open **SQL Editor** → **New query**, paste the whole SQL → **Run**. If there is an error, paste the error into Copilot and ask for a corrected SQL, then run again from a fresh state (if a half-run left tables behind, delete them under **Table Editor** or ask Copilot for a "drop everything" script).
6. Get your keys: Dashboard → **Project Settings** → **API** (or "API Keys"): copy the **Project URL** and the **publishable / anon** key (never the `service_role`/secret key).
7. In the project root create `.env.local`:
   ```
   VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
   ```
   Check that `.gitignore` contains `.env.local` (`git status` must not list it). Commit the Copilot rules and `supabase/schema.sql`.

**Check it works:**
- **Table Editor** lists: `households`, `household_members`, `household_settings`, `meals`, `pantry_items`, `plan_entries`, all marked **RLS enabled**.
- **Database → Functions** lists `create_household`, `join_household`, `rotate_join_code`, `leave_household`, `save_cell` and others.
- **Authentication → Sign In / Providers** shows anonymous sign-ins enabled.
- `git status` does not show `.env.local`.

### Phase S1: Client and anonymous sign-in
**Prompt:**
> Read SPEC_SYNC.md sections 2, 5.1 and 5.2. Install `@supabase/supabase-js`. Create `src/data/supabase/client.ts` (reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, persists the session, auto-refreshes the token, and throws a clear error if the variables are missing) and `auth.ts` with `ensureSession()` that returns the current session or calls `signInAnonymously()`. Add `.env.example` with empty values and make sure `.env.local` is git-ignored. Add an `AuthProvider` in `src/features/household/` that calls `ensureSession()` on app start and shows a simple loading screen and a friendly error screen (with a Retry button). For now add a small temporary debug line in Settings showing "Signed in anonymously: <first 8 characters of user id>". Do not change any data code yet.

**Check it works:**
- `npm run dev`: the app starts; Settings shows the short user id.
- Refresh the page: the **same** id is shown (the session is remembered).
- Supabase Dashboard → **Authentication → Users**: one user, marked anonymous.
- A private window shows a **different** id.

### Phase S2: Households (create, join, invite link, settings)
**Prompt:**
> Read SPEC_SYNC.md sections 2.2, 2.3 and 5.6. Implement `src/data/supabase/household.ts` with functions to create a household (RPC `create_household`), join (RPC `join_household`), rotate the code (RPC `rotate_join_code`), leave (RPC `leave_household`) and fetch my household (query `household_members` joined with `households`, plus its settings). Implement `AuthGate`, `WelcomeScreen` (create or join), the `/join/:code` route for invite links (HashRouter), and `HouseholdSettings` in Settings (name, code with Copy, Copy invite link, Generate new code with confirm, Leave with confirm). Keep the active household id in `localStorage`. Add a pure helper to normalize and format join codes (`XXXX-XXXX-XXXX`, accepts lowercase, spaces and dashes) with unit tests. Map the server errors `invalid_code` and `not_authenticated` to friendly messages. The rest of the app can still use the old local data for now, but it must only be reachable after a household is active.

**Check it works:**
- First start: Welcome screen. **Create** a household: you see a code like `K7M2-QX9T-4HPA`; Copy code and Copy invite link work. Continue opens the app.
- Dashboard → Table Editor: one row in `households`, one in `household_members`, one in `household_settings`.
- Open a **private window**, use the invite link: it joins directly. `household_members` now has two rows.
- Another private window: type a wrong code: friendly error (after about a second). Type the right one in lowercase without dashes: it joins.
- Settings → Generate new code: the new code works for a new window; the old code now fails; the windows that already joined still work.
- Leave household: you return to the Welcome screen.

### Phase S3: Cloud repositories (not wired in yet)
**Prompt:**
> Read SPEC_SYNC.md sections 4.1, 5.2 and 5.3. Implement `mappers.ts` (row ↔ model for Meal, PantryItem, PlanEntry, settings; add `bought: boolean` to PantryItem) with unit tests, `src/lib/copyWeekPlan.ts` (pure `planCopyWeek`) with unit tests that cover both modes, +7 day shifting and month/year boundaries, and the four repositories in `src/data/supabase/` implementing the existing interfaces for the current household. Add the `knownIds` argument to `saveCell` (call the `save_cell` RPC), implement `findByName` as an escaped case-insensitive match, handle Postgres error 23505 on dish and pantry inserts by returning the existing record, throw an `OfflineError` for writes while offline, and emit changes on a `changeBus` after every successful write. The settings repository combines household settings (week start, locale) with `lastActivePlan` from `localStorage`. Do not switch the app over yet. Add a temporary developer page (route `#/dev`) with buttons that: create a dish and a pantry item, list them, save a two-dish cell and list it, and soft delete one.

**Check it works:**
- `npm test` passes, including mapper and `planCopyWeek` tests.
- On the temporary dev page, the buttons work and the new rows appear in the Supabase **Table Editor** (with your household id).
- Saving a cell with two dishes creates two `plan_entries` rows with `sort_order` 0 and 1; saving it again with one dish soft-deletes the other (`deleted = true`).
- In a private window joined to a **different** household, the dev page lists none of these rows (data separation works).

### Phase S4: Switch the app to cloud data
**Prompt:**
> Read SPEC_SYNC.md sections 5.3 to 5.5 and 6. Switch the whole app from the Dexie repositories to the Supabase repositories: update `DataProvider`, rewrite `src/data/hooks.ts` to a generic `useRemoteQuery(key, fetcher, tables)` hook that fetches on mount and refetches (debounced about 150 ms) when `changeBus` emits one of its tables, and update every screen that used the old hooks (planner grid, day view, cell editor, dish picker, Dishes page, Pantry, To Buy, Settings). Handle loading and error states in a simple, friendly way and show the `OfflineError` toast on failed writes. The cell editor must pass the ids it loaded as `knownIds` when saving. Update "Copy last week", "Clear week" (with Undo) and "Copy to other plan" to use the new repositories. Remove the temporary dev page. Keep the Dexie database only for later use as a cache and remove the old Dexie repositories and their tests once everything works (tests for the pure logic must remain).

**Check it works:**
- Create a week plan with several dishes, add pantry items, flag items on To Buy: everything works as before, and the data shows up in the Supabase Table Editor.
- Refresh the page and close/reopen the browser: your data is still there.
- Test Copy last week (both modes), Clear week + Undo, Copy to Daughter plan, print.
- Open the app in a private window and join with your invite link: you see the **same** plan (it may need a manual refresh for changes; live updates come in the next phase).
- `npm test` and `npm run build` pass.

### Phase S5: Live updates
**Prompt:**
> Read SPEC_SYNC.md section 5.4. Implement `src/data/supabase/realtime.ts`: one channel per household listening to `postgres_changes` (`event: '*'`) on `meals`, `pantry_items`, `plan_entries` and `household_settings`, each filtered with `household_id=eq.<id>`, calling `changeBus.emit(table)`. Start it when a household becomes active and stop it on leave. On `visibilitychange` (page visible) and on the browser `online` event, emit all tables to refetch and re-subscribe if the channel is closed. Add a small status indicator in the top bar (green "Live", amber "Reconnecting", grey "Offline") and make it readable on phone.

**Check it works:**
- Two windows (normal and private), both joined to the same household, side by side: add a dish to a cell in one: it appears in the other within a few seconds without refreshing. Test Pantry changes and To Buy flags too.
- Set a pantry item to Out in one window: the other shows it Out and the To Buy badge count updates.
- Lock your phone for a minute, unlock it: the data catches up on its own.
- Turn off Wi-Fi on the laptop: the indicator turns grey; turn it on: it returns to green and data syncs.

### Phase S6: Shared shopping ticks and concurrency checks
**Prompt:**
> Read SPEC_SYNC.md section 6 (rules 1, 2 and 3). (1) Make the "bought" tick on the To Buy page use the shared `bought` field of the pantry item, with the reset rules from section 6 (restocked, clear all flags, and whenever `needsToBuy` becomes false). (2) Verify and fix as needed the concurrency behavior: saving a cell must not delete dishes that another person added after this editor was opened (use `knownIds`), creating a dish or pantry item with a name that already exists (even created at the same moment by another device) must reuse the existing one instead of showing an error. Add unit tests for the `bought` reset rules and for any pure logic involved. Show a small non-blocking notice in the cell editor if the same cell changed remotely while it was open ("Someone else changed this cell; their dishes will be kept").

**Check it works:**
- In two windows: tick an item in the To Buy list in one: the tick appears in the other. "Mark ticked as restocked" in one updates both.
- Open the **same cell** in both windows. In window 1 add "Dish A" and save. In window 2 (still open, loaded before) add "Dish B" and save: the cell now has **both** A and B.
- In both windows add a **new** dish with the same name at about the same time: you end up with one dish in the library, no error.
- `npm test` passes.

### Phase S7: Offline viewing
**Prompt:**
> Read SPEC_SYNC.md sections 5.4 and 5.5. Implement `src/data/supabase/cache.ts` as a small table in the existing Dexie database (key, JSON value, savedAt). In `useRemoteQuery`, store each successful result under its key; when a fetch fails because the browser is offline or the network is unreachable, return the cached copy with `stale = true`. Add an offline banner ("Offline: showing last saved data. Editing is paused.") and keep write attempts showing the offline toast. Make sure the PWA still loads offline and that going back online refreshes everything automatically. Clear the cache when leaving a household. Unit test the cache fallback logic with a mocked fetcher.

**Check it works:**
- Load the planner, To Buy and Pantry pages, then switch the browser to offline (DevTools → Network → Offline, or airplane mode on the phone): you can still view the last loaded plan and the To Buy list, with the banner.
- Trying to edit shows the offline message and changes nothing.
- Going back online removes the banner and loads fresh data.
- Leaving the household clears what you saw offline.

### Phase S8: Backup (export/import) and cleanup
**Prompt:**
> Read SPEC_SYNC.md section 6 (rule 4). Rewrite `src/data/backup.ts` so Export reads dishes, pantry items and plan entries (non-deleted) through the repositories into the existing JSON format (include `bought`), and Import supports Replace (soft-delete the household's current data, then insert) and Merge (add what is missing, matching dishes and pantry items by name case-insensitively and plan entries by date, plan, slot and title), with a confirm dialog that says the change affects everyone in the household. Imported records need new ids where they would collide and the current household id; map `mealId` and `ingredientIds` to the new dish and pantry ids. Unit test the id-remapping logic. Finally search the project for unused leftover code from the old Dexie data layer and remove it, except the cache table, and run build and tests.

**Check it works:**
- Settings → Export: you get a JSON file. Import it with **Merge**: no duplicates appear. Import with **Replace** after changing some data: the data returns to the export state in both windows.
- Linked ingredients of dishes still work after import (availability dots).
- `npm test` and `npm run build` pass; no unused old repository files remain.

### Phase S9: Deploy and share
**Prompt:**
> Update the GitHub Actions workflow that deploys to GitHub Pages so the build step receives `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from GitHub repository **variables** (not secrets in the code). Give me step-by-step instructions (including the exact GitHub settings pages to click) to create these two repository variables. Also check that the HashRouter invite link `#/join/<code>` works when deployed under the repository base path, and that the PWA service worker updates cleanly to the new version (users should not be stuck on the old offline copy; add a simple "New version available, reload" prompt if the plugin supports it).

**Then you do:**
1. Create the two repository variables in GitHub (Settings → Secrets and variables → Actions → **Variables** tab).
2. Merge and push:
   ```powershell
   git checkout main
   git merge sync
   git push
   ```
3. Wait for the deployment, open the live address with a hard refresh (`Ctrl+F5`).
4. On the live site: **Create a household** (or join the one you used while testing by entering its code), copy the **invite link**, and send it to your wife (for example by message). She opens it on her phone and taps through: add to home screen if you want the app icon.
5. Both phones/laptops: plan something together and watch it update live.

**Check it works:**
- The live site works for you; the invite link joins your wife automatically on her phone.
- Changes made on one phone appear on the other and on the laptop.
- The status indicator shows "Live".
- You noted the household code somewhere safe.
- Optional cleanup: `git branch -d sync`.

### Phase S10 (optional, recommended before sharing the URL beyond family): Hardening
**Do this if you'll hand the link to other families or post it anywhere public.**

**Prompt:**
> Read SPEC_SYNC.md section 7. Add Cloudflare Turnstile (invisible or managed) to the anonymous sign-in: load the Turnstile widget on first sign-in, pass the resulting token as the captcha token in `signInAnonymously`, and handle failures with a friendly retry message. Put the Turnstile site key in an env variable (`VITE_TURNSTILE_SITE_KEY`, also as a GitHub repository variable). Give me step-by-step instructions to create the Turnstile widget in Cloudflare (allowed domain: my GitHub Pages domain and localhost for testing) and to enable CAPTCHA protection under Authentication → Attack Protection in the Supabase dashboard using the Turnstile secret key (the secret key goes only into the Supabase dashboard, never into the app or the repo).

**Check it works:**
- A fresh private window signs in successfully (the widget passes automatically in most cases).
- Existing devices keep working (their session is already established).
- The app shows a clear message if the CAPTCHA fails instead of a blank screen.

Other hardening options (no Copilot needed): in the Dashboard you can disable the unused Email provider (Authentication → Providers), and you can switch off household creation as described in section 7 once everyone who needs one has theirs.

---

## 10. When you get stuck

The table in `SPEC.md` section 16 still applies. Extra cases for the online version:

| Situation | What to do |
|---|---|
| "Missing environment variables" or the app can't connect | Check `.env.local` (names must match exactly, restart `npm run dev` after editing). On the live site, check the two GitHub repository variables and re-run the deployment. |
| The app shows an error about the server / nothing loads | Open the Supabase dashboard: a free project that was inactive for a week may be **paused**. Click **Restore**, wait a minute, retry. |
| Everything loads but lists are empty | Probably the device isn't a household member (cleared browser data). Use the invite link or code again. Check `household_members` in the Table Editor. |
| "permission denied" or "new row violates row-level security" | A policy or grant is missing or the household id is wrong. Paste the exact error into Copilot with: "Check this against supabase/schema.sql and tell me which statement is missing; do not weaken the policies." |
| SQL error when running the schema | Paste the error into Copilot, get a corrected script, and run it on a clean database (delete leftovers in the Table Editor first). |
| Realtime updates never arrive | Check the `alter publication supabase_realtime ...` statement ran (Dashboard → Database → Publications shows the four tables), the status indicator, and that both windows are in the **same** household. |
| Changes seem to arrive only after refresh on the phone | The browser suspended the connection. Check the `visibilitychange`/`online` refetch from section 5.4 is implemented. |
| Joining with a code fails | Codes ignore case, dashes and spaces. If it still fails the code may have been rotated; get the current one from Settings → Household on a joined device. |
| You lost access after clearing browser data | Join again with the household code or invite link. Your data is safe in the cloud. |
| You want to go back | `git checkout main` returns to the last version on `main`; Supabase data stays in the cloud and can be exported from Settings. |

**Golden rule (unchanged):** one phase at a time, commit after every working phase, and never commit keys.

---

## 11. Acceptance criteria

- [ ] I can create a household and get a code and an invite link.
- [ ] My wife can join with the link or code on her own phone/laptop, without an account.
- [ ] A device that doesn't know the code sees no data; households never see each other's data.
- [ ] We both see the same plan, dishes, pantry and To Buy list.
- [ ] Changes made on one device appear on the others within a few seconds, without refreshing.
- [ ] Two people editing the same cell don't lose each other's dishes.
- [ ] To Buy ticks are shared live.
- [ ] Offline, I can still view the last loaded plan and To Buy list; editing shows a clear offline message.
- [ ] Export/Import works against the cloud data.
- [ ] The code can be rotated, and a device can leave a household.
- [ ] The live site on GitHub Pages works on laptop and phone (installable PWA).
- [ ] No secret keys are in the repository; all tables have RLS enabled.
- [ ] `npm run build` and `npm test` pass.
