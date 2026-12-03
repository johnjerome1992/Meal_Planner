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