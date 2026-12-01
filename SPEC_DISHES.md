# Addendum (Lite): Multiple Dishes per Meal Slot

> **What this is:** a short addendum to `SPEC.md`. After this change every meal slot (Breakfast, Lunch, Snacks, Dinner) can hold **more than one dish**, for example Monday Lunch = *White rice* + *Chicken curry*. Where this file and `SPEC.md` disagree, **this file wins**. Everything not mentioned here stays as it is.
>
> **This is the "lite" version:** it assumes you have **no real data to keep**, so there are no backup, migration or compatibility steps. If you ever have real data, tell Copilot or ask for the full version.
>
> **How to use it:** put this file in the project root next to `SPEC.md` (replace any older `SPEC_DISHES.md`). In Copilot Chat (Agent mode) attach **both** files, then work through the phases in section 8 one at a time (prompt → approve commands → test in browser → commit).

---

## 1. Concept

```
Meal slot (Lunch on Monday)  →  Dishes (White rice, Chicken curry)  →  Ingredients
```

| Your concept | What it is in the app | Change needed |
|---|---|---|
| Meal slot (Breakfast, Lunch, Snacks, Dinner) | The `slot` of a plan entry | None |
| **Dish** | What the library currently calls a **Meal** | Rename in the UI only |
| Ingredient | `PantryItem`, linked from a `Meal` via `ingredientIds` | None |
| Several dishes in one slot | Not possible today (one entry per cell) | **The real change** |

**Approach:** a cell can now contain **several `PlanEntry` records**, one per dish. No new tables or concepts.

### Naming decision
- **UI says "Dishes"** (Dishes page, "Add dish", "Browse dishes", ...).
- **Code keeps the existing names** (`Meal`, `mealId`, `MealsPage`, `MealPickerPanel`, route `#/meals`). Renaming code identifiers has no visible benefit and is risky with Copilot. Add this comment at the top of `models.ts`: `// NOTE: "Meal" in code = "Dish" in the UI.`

---

## 2. Scope

**In scope**
1. Several dishes per slot (add, edit, remove, order).
2. Quick typing: `White rice + Chicken curry` becomes two dishes.
3. The picker panel can select several dishes in a row.
4. Stacked dishes shown in the grid, the phone day view and print.
5. UI wording changed from Meals to Dishes.
6. Existing features (availability, copy week, copy to other plan, clear, undo, usage tracking) work per dish.

**Later ideas (not part of this change):** week shopping check (add all missing ingredients for the week to To Buy), "often paired with" suggestions, saved combos, dish roles and drag reordering. Ask for these once you've used the app for a few weeks.

---

## 3. Preparation (once)

In the VS Code terminal (PowerShell):

```powershell
git status
git checkout -b dishes
```
`git status` should be clean (commit first if not). The branch keeps your working code on `main` safe until the change works.

Append this to `.github/copilot-instructions.md`:

```markdown
# Dishes change (see SPEC_DISHES.md)
- SPEC_DISHES.md overrides SPEC.md where they differ.
- A meal slot cell (date + plan + slot) can contain MULTIPLE PlanEntry records (one per dish). Never assume one entry per cell, and never match entries by date+plan+slot when saving; match by id.
- In the UI the library items are called "Dishes". In code keep the existing names (Meal, mealId, MealsPage...). Do not rename code identifiers.
- There is no real data to preserve. If the database schema must change, change it directly; I will clear the browser's site data.
```

Then `git add .` and `git commit -m "Update Copilot rules for dishes"`.

---

## 4. Data model changes

```ts
export interface PlanEntry extends BaseRecord {
  weekStart: string;
  date: string;
  plan: PlanType;
  slot: MealSlot;
  mealId?: string;       // link to the dish in the library (unchanged)
  title: string;         // dish name (unchanged)
  details?: string;      // details for this dish in this cell (unchanged)
  order: number;         // NEW (required): position inside the cell, 0 = first
}
```

- **The "one entry per cell" rule is removed.** A cell may hold any number of non-deleted entries, shown sorted by `order`, then `createdAt`. Sensible UI limit: 10 dishes per cell.
- **Dexie schema:** the `[date+plan+slot]` index must be a **normal (non-unique)** index (in Dexie, a unique index starts with `&`). Change the schema however is simplest; you do not need to keep old versions or migrate data. After a schema change, clear the browser's old test data: `F12` → Application tab → Storage → **Clear site data**.

```ts
export interface CellDishDraft {
  id?: string;        // existing PlanEntry id, undefined for a new dish
  title: string;
  details?: string;
  mealId?: string;    // set when chosen from the library
}
```

---

## 5. Repository changes

In `PlanRepository` (`src/data/repositories.ts`) **add**:

```ts
listCell(date: string, plan: PlanType, slot: MealSlot): Promise<PlanEntry[]>; // sorted by order, then createdAt

// Replace the whole content of one cell in ONE atomic transaction:
//  - drafts with an id        -> update that entry (title, details, mealId, order = index)
//  - drafts without an id     -> create a new entry (order = index)
//  - existing entries missing from the drafts -> soft delete
saveCell(date: string, plan: PlanType, slot: MealSlot, drafts: CellDishDraft[]): Promise<{ created: PlanEntry[]; deletedIds: string[] }>;

restoreEntries(ids: string[]): Promise<void>; // undo a soft delete
```

Rules:
- `upsertEntry` works **by `id` only**. It must **never** find or overwrite another entry because it has the same date, plan and slot. (This is the most likely leftover from the first version and the most important thing to fix.)
- `getWeek` returns **all** entries (several per cell), sorted by date, slot, order.
- `copyWeek` copies every dish of every cell (shifted +7 days). In `fill_empty` mode a cell counts as empty only when it has **no** non-deleted entries; a cell that already has dishes is left completely untouched.
- "Copy to the other plan" (desktop editor button) copies **all** dishes of the cell, asking for confirmation before replacing a non-empty target cell.
- "Clear cell" soft-deletes **all** dishes of the cell; Undo restores all of them.

---

## 6. Screens and UX changes

### 6.1 Cell editor (replaces SPEC.md 8.2 "Cell editor")
Popover on laptop, bottom sheet on phone. It edits a **local draft list**; nothing is written until **Save**.

- A vertical list of **dish rows**. Each row has:
  - **Dish name**: autocomplete combobox from the library (when the text contains `+`, suggestions use the text after the last `+`).
  - **Details**: collapsed behind a small "Add details" link, shown open when the row already has details.
  - **Remove** button (×).
  - Availability dot if the dish has linked ingredients (existing logic).
- Below the list: **+ Add dish** (adds an empty focused row) and **Browse dishes** (opens the picker, see 6.3).
- An empty cell opens with one empty, focused row.
- Buttons: **Save**, **Clear** (whole cell), **Cancel**. `Enter` in a name field saves; `Esc` cancels. Empty rows are ignored on save.
- **Quick typing with +** (section 7.1): on Enter, on Save, or when leaving the field, `White rice + Chicken curry` becomes two rows.
- **Auto-add to library:** on Save, every dish name that does not exist in the library (case-insensitive) creates a new `Meal` (suitableFor = current plan, category = the slot) and is linked via `mealId`. Show **one** toast: "Added 'Pasta bake' to your dishes" for one dish, or "Added 3 new dishes to your library" for several.
- Desktop only: "Copy to Daughter plan" / "Copy to Adults plan" copies the whole cell.
- The availability hint covers all dishes in the editor and lists missing ingredients per dish.

### 6.2 Showing dishes in the planner
**Laptop grid**
- Each cell shows its dishes **stacked, one per line**.
- Exactly **one** dish: show its details (muted, 2 lines) like before.
- **2 or more** dishes: titles only (details are in the editor and in print).
- At most **4** lines; beyond that show "+N more". Rows grow in height as needed and stay aligned.

**Phone day view:** each slot card lists all its dishes with details under each title.

**Print:** every dish of every cell with its details, no "+N more", no truncation.

### 6.3 Meal picker panel (replaces "click fills the cell" in SPEC.md 8.3)
When opened from the cell editor, the picker is in **multi-select mode**:
- Clicking a dish **adds it as a new row** in the editor and shows a check mark. Clicking a checked dish removes that row again.
- Dishes already in the editor are pre-checked.
- The panel **stays open**; a **Done** button closes it.
- "+ New dish" creates the dish in the library **and** adds it to the editor.
- On phone it is a full-screen sheet.

### 6.4 Wording: Meals becomes Dishes (UI text only)

| Old text | New text |
|---|---|
| Meals (navigation, page title) | Dishes |
| Add meal | Add dish |
| Browse meals | Browse dishes |
| + New meal | + New dish |
| Meal name | Dish name |
| "Added 'X' to your meals" | "Added 'X' to your dishes" |
| No meals yet. Add your first meal | No dishes yet. Add your first dish |
| Meal picker, Meal form, ... | Dish picker, Dish form, ... |

Keep Breakfast, Lunch, Snacks, Dinner unchanged. Search the whole `src` folder for hard-coded strings, not only `en.ts`.

---

## 7. Business rules

### 7.1 Quick typing with `+` (pure function, unit tested)

```ts
// src/lib/parseDishInput.ts
export function parseDishInput(input: string): string[]
```

- Split on `+`, trim each part, collapse repeated spaces.
- Remove empty parts and case-insensitive duplicates (keep the first).
- Return at most 10 names.
- Accepted limitation: a dish name that itself contains `+` can't be typed this way.

Must be tested:

| Input | Output |
|---|---|
| `White rice + Chicken curry` | `["White rice", "Chicken curry"]` |
| `A+B+C` | `["A", "B", "C"]` |
| `  Rice  +  ` | `["Rice"]` |
| `""` | `[]` |
| `Mac & cheese` | `["Mac & cheese"]` |
| `Rice + rice` | `["Rice"]` |

### 7.2 Availability for a cell
The cell's indicator is the **worst** status among its dishes: red (some ingredient out) > amber (some low) > green > none. Dishes without linked ingredients are ignored.

### 7.3 Usage tracking
Per dish: when a dish is newly added to a cell (or changed to another library dish), set its `lastUsedAt` and increment `useCount`. Re-saving an unchanged cell must **not** increment anything.

### 7.4 Ordering
`order` equals the row's position (0, 1, 2, ...) when saving.

---

## 8. Implementation phases

**Routine (same as before):** Copilot Chat in **Agent mode** → attach `SPEC.md` **and** `SPEC_DISHES.md` → paste the prompt → approve commands → go through "Check it works" in the browser → commit:
```powershell
git add .
git commit -m "Dishes phase N done"
git push -u origin dishes
```
(`-u origin dishes` is only needed the first time you push this branch.) Every prompt implicitly ends with: *"Follow .github/copilot-instructions.md. Run the build and tests, then give me a manual test checklist."*

### Phase 0: Preparation
Do section 3 (branch + Copilot rules).

**Check it works:** `git branch` shows `* dishes`.

### Phase 1: Data layer and cell editor
**Prompt:**
> Read SPEC_DISHES.md sections 4, 5 and 6.1. First inspect `src/data/dexie/db.ts` and the planRepo implementation and tell me (1) whether the `[date+plan+slot]` index is unique and (2) whether `upsertEntry` or any other method looks up or overwrites an entry by date+plan+slot. Then make the changes: add the required `order` field to `PlanEntry`, make the `[date+plan+slot]` index non-unique (change the schema directly; there is no data to migrate), make `upsertEntry` work by `id` only, and add `listCell`, `saveCell` (single atomic transaction) and `restoreEntries`. Update `getWeek` and `copyWeek` as described in section 5. Add the NOTE comment to `models.ts`. Then rework `CellEditor` into a list of dish rows (name combobox with library autocomplete, details behind an "Add details" link, a remove button per row), a "+ Add dish" button, and Save, Clear and Cancel. It edits a local draft list and writes on Save using `saveCell`; empty rows are ignored; Enter saves; Esc cancels; unknown dish names create library Meals automatically with one summary toast; Clear soft-deletes the whole cell with an Undo toast calling `restoreEntries`. Keep the existing "Browse dishes" button working (it may add a single dish as a new row for now). The grid and day view only need to show all dishes of a cell as plain stacked lines for now. Write unit tests with fake-indexeddb for: several entries in one cell, `saveCell` create/update/remove/reorder, `listCell` ordering, and `copyWeek` in both modes with multi-dish cells.

**Check it works:**
- Copilot tells you what it found about the index and the upsert behavior.
- After the schema change, clear the site data once (`F12` → Application → Storage → Clear site data) and reload.
- Add "White rice" and "Chicken curry" to Monday Lunch: both appear after saving.
- Remove one, save: it's gone. Clear the cell: all dishes vanish, and Undo brings them all back.
- A new dish name shows up on the Dishes (Meals) page; the same name in different capitalization doesn't create a duplicate.
- Same behavior in phone mode (bottom sheet). Refresh keeps everything.
- `npm test` passes.

### Phase 2: Display in grid, day view and print
**Prompt:**
> Read SPEC_DISHES.md section 6.2. Polish how multiple dishes are shown: laptop grid cells show dishes stacked one per line (titles only when there are 2 or more dishes; with exactly one dish show details as before), at most 4 lines then "+N more"; rows grow in height and the grid stays tidy. The phone day view cards list all dishes with their details. Update the print view so every cell lists all dishes with details, no truncation. Make sure "Both" printing still works.

**Check it works:**
- A cell with 2 dishes shows 2 lines; with 6 dishes shows 4 lines and "+2 more".
- A cell with exactly one dish shows its details.
- The phone day view shows every dish with details.
- Print preview (Adults, Daughter, Both): every dish and detail is printed, nothing cut off.

### Phase 3: Quick `+` typing and multi-select picker
**Prompt:**
> Read SPEC_DISHES.md sections 6.3 and 7.1. (1) Implement `src/lib/parseDishInput.ts` with the exact rules and unit tests for every example in the table. Use it in `CellEditor`: when a dish name field contains `+`, on Enter, on Save, or when the field loses focus, replace that row by one row per parsed name (the first row's details stay on the first name; new rows go right after it). Autocomplete should use only the text after the last `+` while typing. (2) Change `MealPickerPanel`, when opened from the CellEditor, into multi-select mode: clicking a dish adds it as a new row in the editor and shows a check mark, clicking a checked dish removes that row, dishes already in the editor are pre-checked, the panel stays open, and a "Done" button closes it. "+ New dish" creates the dish and adds it to the editor. It must work as a full-screen sheet on phone.

**Check it works:**
- Type `White rice + Chicken curry` in an empty cell and press Enter: it saves as two dishes.
- Type `A + B + C` in a row and click away: three rows appear. `Mac & cheese` stays one dish. `Rice + rice` collapses to one.
- Browse dishes, click three dishes: three rows appear and the panel stays open. Click one again: it's removed. Done closes the panel; Save writes the cell.
- "+ New dish" in the picker creates and adds it. All of this also works in phone mode.
- `npm test` passes.

### Phase 4: Wording (Meals becomes Dishes)
**Prompt:**
> Read SPEC_DISHES.md section 6.4. Change only the visible UI text from Meal(s) to Dish(es) as in the table: navigation, page titles, buttons, labels, toasts, empty states, placeholders and aria-labels. Do not rename any code identifiers, routes, database fields or file names. Search the whole `src` folder for hard-coded strings, not just `en.ts`. Keep Breakfast, Lunch, Snacks and Dinner unchanged.

**Check it works:**
- Click through every page and open every dialog: no leftover "Meal"/"Meals" text where it means a dish.
- Everything still works; the address still says `#/meals` (intentional).

### Phase 5: Week tools and availability with several dishes
**Prompt:**
> Read SPEC_DISHES.md sections 5, 7.2 and 7.3. Verify and fix as needed: (1) "Copy to Daughter/Adults plan" copies all dishes of the cell, asking for confirmation before replacing a non-empty target cell; (2) Copy last week copies all dishes and "Only fill empty cells" leaves non-empty cells untouched; (3) Clear week and Undo work with multi-dish cells; (4) the cell availability indicator shows the worst status among its dishes and the editor hint lists missing ingredients per dish; (5) usage tracking increments per newly added dish only and never double counts when a cell is re-saved unchanged. Add unit tests for the cell availability rule, usage tracking and copy-to-other-plan if not covered yet.

**Check it works:**
- Fill Monday Lunch with two dishes, use "Copy to Daughter plan": both appear in the Daughter plan.
- Copy last week into an empty week: all dishes appear on the correct shifted days. Try "Only fill empty cells" on a partly filled week.
- Link ingredients to two dishes in the Dishes page, set one ingredient Out in the Pantry: the cell shows a red indicator and the hint names the right dish and ingredient.
- Save a cell twice without changes: the use counts don't go up the second time.
- `npm test` passes.

### Phase 6: Merge and deploy
1. Do one last click-through on localhost.
2. Merge into `main` and push (this triggers your existing GitHub Pages deployment):
   ```powershell
   git checkout main
   git merge dishes
   git push
   ```
3. Wait for the deployment, then reload the live site with `Ctrl+F5`. If the live site shows an error or empty screen, clear its site data once (`F12` → Application → Storage → Clear site data) because the database structure changed. For the installed phone app, close it fully and reopen it, or reload twice.
4. Optional cleanup: `git branch -d dishes`.

**Check it works:** on the live site you can add several dishes to a slot, on laptop and phone.

---

## 9. When you get stuck

The table in `SPEC.md` section 16 still applies. Extra cases:

| Situation | What to do |
|---|---|
| Saving a second dish **replaces** the first | The old one-entry-per-cell logic is still in the code. Tell Copilot: "Saving a second dish replaces the first. Check `upsertEntry`, `saveCell` and any lookup by date+plan+slot; entries must only be matched by id. Fix it without changing anything else." |
| Error mentioning "ConstraintError" or "uniqueness" | The `[date+plan+slot]` index is still unique. Ask Copilot to make it non-unique, then clear the site data. |
| App shows a blank page or database error right after a schema change | `F12` → Application → Storage → **Clear site data**, then reload. |
| The live site still shows the old version | Hard refresh with `Ctrl+F5`; on the phone close the installed app fully and reopen it. |
| You want to abandon the change | `git checkout main` returns to your old working app. The `dishes` branch stays available to retry. |

**Golden rule (unchanged):** one phase at a time, commit after every working phase.

---

## 10. Acceptance criteria

- [ ] Every slot can hold several dishes; I can add, edit and remove them and they keep their order.
- [ ] Typing `White rice + Chicken curry` and pressing Enter creates two dishes.
- [ ] The picker lets me tick several dishes in a row and press Done.
- [ ] New dish names are added to the library automatically (no duplicates by capitalization).
- [ ] The laptop grid shows stacked dishes (max 4 then "+N more"), the phone day view shows all dishes with details, and print shows everything.
- [ ] Copy to the other plan, Copy last week, Clear and Undo work with multi-dish cells.
- [ ] A cell's availability indicator reflects the worst ingredient status among its dishes.
- [ ] The UI says "Dishes" instead of "Meals"; Breakfast/Lunch/Snacks/Dinner are unchanged.
- [ ] `npm run build` and `npm test` pass.
