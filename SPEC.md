# Family Meal Planner: Build Specification

> This document is the single source of truth for building the app. It is written for **GitHub Copilot (Agent mode in VS Code)** and for a builder with **no React/JavaScript experience** on **Windows**. Read sections 3 and 4 first (setup and how to work with Copilot), then work through the phases in section 15 one at a time. Keep this file in the repo root as `SPEC.md`.

---

## 1. Overview

A simple, friendly web app (installable PWA) for a two-adult household with a daughter to:

1. Plan meals for the coming week (planning happens mostly on Sunday evening, on a laptop).
2. Keep a growing library of meals so planning is quick (pick, don't retype).
3. Track which ingredients are currently at home (In stock / Low / Out).
4. Generate a "To Buy" list from pantry status that can be copied or downloaded.
5. View and tweak the plan during the week on a phone.

**Usage pattern:** laptop (Windows) for planning, phone for viewing and quick edits. Both must work well.
**Data:** v1 stores data locally in the browser (no accounts, no server). The architecture must make it easy to add shared online sync later (see sections 6 and 17).

### Non-goals for v1
- No user accounts or authentication.
- No real-time multi-user sync (designed for, not built).
- No nutrition tracking, recipes with steps, or grocery store integrations.

---

## 2. Assumptions (change if needed)

| Setting | Default | Notes |
|---|---|---|
| Week starts on | Monday | Make this a setting (Monday/Sunday). |
| Language | English | Put all UI strings in one place (`src/i18n/en.ts`) so German can be added later. |
| Date format | Locale-based (`Intl.DateTimeFormat`) | |
| Plans | Two: `adults` and `daughter` | Fixed set in v1. |
| Meal slots | `breakfast`, `lunch`, `snack`, `dinner` | Fixed set in v1. Labels: Breakfast, Lunch, Snacks, Dinner. |
| Builder's OS | Windows 10/11 | Commands below use PowerShell. |
| Builder's coding experience | None | Copilot writes the code; the builder checks behavior, not code. |

---

## 3. Prerequisites and setup (Windows)

### 3.1 Install the tools (one time)

You need four things. Open **PowerShell** (Start menu → type "PowerShell") and run the commands below. If `winget` is not available, download the installers from the official websites instead.

| Tool | Why | Install command |
|---|---|---|
| **Node.js (LTS)** | Runs the build tools | `winget install OpenJS.NodeJS.LTS` |
| **Git** | Saves versions of your project (your "undo" safety net) | `winget install Git.Git` |
| **VS Code** | The editor where Copilot lives | `winget install Microsoft.VisualStudioCode` |
| **GitHub account + Copilot** | The AI that writes the code | Sign up at github.com and enable Copilot (a Free plan exists; a paid plan gives more usage) |

**Close and reopen PowerShell** after installing, then verify:

```powershell
node -v
npm -v
git --version
```

Each should print a version number. Then tell Git who you are:

```powershell
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

### 3.2 VS Code setup
1. Open VS Code and install the extension **GitHub Copilot** (this also installs **Copilot Chat**).
2. Sign in to GitHub when prompted (bottom-left account icon).
3. Open the Chat view (`Ctrl+Alt+I`). In the chat box, switch the mode dropdown from "Ask" to **Agent**. Agent mode can create files and run commands for you (it asks for your approval before running commands).

### 3.3 Create the project folder and GitHub repository
1. Create a folder, for example `C:\Projects\meal-planner`, and open it in VS Code (`File → Open Folder`).
2. Copy this file into the folder and rename it `SPEC.md`.
3. Open the VS Code terminal (`Ctrl+`` ` ``) and run:
   ```powershell
   git init
   git add .
   git commit -m "Add spec"
   ```
4. Create the GitHub repo: in VS Code open the Source Control panel and click **Publish to GitHub** (choose private).

### 3.4 Create `.github/copilot-instructions.md`
Create this file in the project (folder `.github`, file `copilot-instructions.md`). Copilot reads it automatically in every chat, which keeps it consistent. Paste exactly:

```markdown
# Project rules for Copilot
- This project is a Family Meal Planner. The full specification is in SPEC.md. Follow it.
- Use React 18 + TypeScript (strict) + Vite + Tailwind CSS + Dexie (IndexedDB) + date-fns + React Router (HashRouter). Do not add other libraries without asking.
- Do not use Redux, Zustand or other state libraries. Use React state, Context, and `dexie-react-hooks` (`useLiveQuery`).
- The UI must never call Dexie directly; all data access goes through the repository interfaces in src/data/repositories.ts.
- Never use `any`. Never hard-delete records; use the `deleted` flag.
- Only do the phase I ask for. Do not refactor or change files from earlier phases unless required, and tell me if you do.
- After making changes, run `npm run build` and `npm test` and fix any errors before telling me you are done.
- At the end of each phase, give me a short plain-language checklist of how to test it manually in the browser.
- The user is not a programmer: explain what you changed in simple terms, and give exact PowerShell commands when something must be run.
- Windows environment: use PowerShell-compatible commands.
```

Commit it: `git add .` then `git commit -m "Add Copilot instructions"`.

### 3.5 Windows tips
- If PowerShell says **"running scripts is disabled on this system"** when running `npm`, run this once and retry:
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
  ```
- Start the app while developing with `npm run dev`, then open the address it prints (usually `http://localhost:5173`). Stop it with `Ctrl+C`.
- To test on your phone while developing, run `npm run dev -- --host`, then open the "Network" address it prints on your phone (both devices on the same Wi-Fi). Windows may ask to allow Node.js through the firewall (choose Private networks).

---

## 4. How to work with Copilot (read this)

You are the **product owner and tester**; Copilot is the programmer. This routine prevents most problems:

1. **One phase at a time** (section 15). Open Copilot Chat in **Agent mode**, attach `SPEC.md` (type `#SPEC.md` or use "Add Context"), and paste the phase prompt.
2. **Approve its commands** when it asks to run things (installing packages, running tests). That's expected.
3. **Run the app** (`npm run dev`) and go through the phase's **"Check it works"** list in your browser.
4. **If it works, commit** (this is your save point):
   ```powershell
   git add .
   git commit -m "Phase N done"
   git push
   ```
5. **If it doesn't work:**
   - Copy the **exact error text** (from the terminal, or the browser: press `F12` → Console tab) and paste it into Copilot with: *"I get this error after Phase N. Fix it without changing anything else."*
   - Describe what you see versus what you expected, in one or two sentences.
   - Attach a screenshot if it's a layout problem (Copilot can read images).
6. **Never stack phases.** Don't start the next phase until the current one is committed.
7. **Use small, specific prompts** for fixes ("The Save button in the cell editor does nothing when I press Enter" is better than "the editor is broken").
8. **If Copilot gets lost** (it keeps breaking things), see section 16.

---

## 5. Tech Stack

- **Framework:** React 18 + TypeScript (strict) + Vite
- **Styling:** Tailwind CSS (use the current official installation method for Vite)
- **Routing:** React Router with `HashRouter` (works on GitHub Pages without extra configuration)
- **State:** plain React state and Context; live database queries via `dexie-react-hooks` (`useLiveQuery`), which automatically refreshes the screen when data changes. **No Zustand, Redux or TanStack Query.**
- **Local storage:** IndexedDB via **Dexie**
- **Dates:** `date-fns`
- **IDs:** `crypto.randomUUID()` (UUIDs, never auto-increment, so records can be synced later)
- **PWA:** `vite-plugin-pwa` (manifest, service worker, installable, offline)
- **Testing:** Vitest + `fake-indexeddb` (unit tests for the data layer and logic). Component tests are optional.
- **Hosting (static):** GitHub Pages (via GitHub Actions) or Netlify / Cloudflare Pages
- **No PDF library:** use print-optimized CSS and the browser's "Save as PDF" (section 11)

---

## 6. Architecture

### 6.1 Principles
1. **UI never talks to Dexie directly.** All data access goes through a repository interface. In v1 the implementation is Dexie; later a Supabase implementation can be swapped in without UI changes.
2. **Sync-ready data model:** every record has `id` (UUID), `createdAt`, `updatedAt` (ISO strings), and `deleted` (soft delete boolean). Never hard-delete.
3. **Feature-based folders** (section 13).
4. **Pure functions for logic** (week calculation, To Buy generation, availability) so they are easy to test. Tests are how Copilot (and you) can be confident the logic is right without reading code.

### 6.2 Repository interfaces (create in `src/data/repositories.ts`)

```ts
export interface MealRepository {
  list(): Promise<Meal[]>;
  get(id: string): Promise<Meal | undefined>;
  upsert(meal: Meal): Promise<void>;
  remove(id: string): Promise<void>; // soft delete
  findByName(name: string): Promise<Meal | undefined>; // case-insensitive
}

export interface PantryRepository {
  list(): Promise<PantryItem[]>;
  upsert(item: PantryItem): Promise<void>;
  remove(id: string): Promise<void>; // soft delete
}

export interface PlanRepository {
  getWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]>; // weekStart = 'YYYY-MM-DD'
  upsertEntry(entry: PlanEntry): Promise<void>;
  removeEntry(id: string): Promise<void>;
  copyWeek(fromWeekStart: string, toWeekStart: string, plan: PlanType, mode: 'replace' | 'fill_empty'): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<AppSettings>;
  update(patch: Partial<AppSettings>): Promise<void>;
}
```

Provide the Dexie implementations in `src/data/dexie/`. Expose them through a single `DataProvider` / `useRepositories()` hook so a future `src/data/supabase/` implementation can be swapped by config. For screens that must update automatically, use `useLiveQuery` inside small custom hooks (e.g. `useWeekEntries(weekStart, plan)`) placed in `src/data/hooks.ts`; this is the one allowed place that may read from the Dexie database object directly.

### 6.3 Backup (important for local-only v1)
Because data lives only in the browser, include **Export data (JSON)** and **Import data (JSON)** in Settings. This is the safety net and also the way to move data between laptop and phone until sync exists.

> Note: data is stored **per browser and per device**. The laptop's Chrome and the phone's browser have separate data until sync is added (section 17). Use Export/Import to move data in the meantime.

---

## 7. Data Model

```ts
export type PlanType = 'adults' | 'daughter';
export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';
export type StockStatus = 'in_stock' | 'low' | 'out';

interface BaseRecord {
  id: string;          // UUID
  createdAt: string;   // ISO
  updatedAt: string;   // ISO
  deleted: boolean;    // soft delete
}

export interface Meal extends BaseRecord {
  name: string;                 // unique (case-insensitive) among non-deleted
  notes?: string;               // optional default details
  category?: MealSlot | 'any';  // optional hint for suggestions; default 'any'
  suitableFor: PlanType[];      // default ['adults','daughter']
  favorite: boolean;
  ingredientIds: string[];      // optional light link to PantryItem ids
  lastUsedAt?: string;          // ISO date, updated when placed in a plan
  useCount: number;             // incremented when placed in a plan
}

export interface PantryItem extends BaseRecord {
  name: string;                 // unique (case-insensitive)
  category: string;             // e.g. 'Dairy', 'Vegetables', 'Pantry', 'Frozen', 'Other'
  status: StockStatus;          // default 'in_stock'
  needsToBuy: boolean;          // explicit "add to To Buy" flag
  quantityNote?: string;        // free text, e.g. "2 packs"
}

export interface PlanEntry extends BaseRecord {
  weekStart: string;            // 'YYYY-MM-DD' of the week's first day
  date: string;                 // 'YYYY-MM-DD' (the actual day)
  plan: PlanType;
  slot: MealSlot;
  mealId?: string;              // link to Meal if chosen from / added to library
  title: string;                // display name (copied from meal name or free text)
  details?: string;             // free-text details for this specific entry
}

export interface AppSettings {
  id: 'settings';
  weekStartsOn: 0 | 1;          // 0 = Sunday, 1 = Monday
  locale: string;               // 'en' default
  lastActivePlan: PlanType;
}
```

**Dexie schema (v1):**
```
meals:       id, name, favorite, deleted, lastUsedAt
pantry:      id, name, category, status, needsToBuy, deleted
planEntries: id, [weekStart+plan], [date+plan+slot], deleted
settings:    id
```

Rule: there is **at most one** non-deleted `PlanEntry` per (`date`, `plan`, `slot`) in v1. Editing a cell upserts that single entry. Clearing a cell soft-deletes it.

---

## 8. Screens and UX

### 8.1 Global layout
- **Top bar:** app name (left), main navigation (center/right), small Settings icon.
- **Navigation items:** `Planner`, `Meals`, `Pantry`, `To Buy`. Show a small badge on `To Buy` with the item count.
- **Desktop/laptop:** top navigation bar.
- **Phone:** bottom tab bar with the same four items.

### 8.2 Planner (home screen)

**Header controls**
- Plan switch (segmented control): **Adults | Daughter**. Remember the last choice.
- Week navigator: `‹ Previous`  `[Mon 1 Dec – Sun 7 Dec 2026]`  `Next ›`, plus a **Today** button and a date picker to jump to any week.
- Actions menu: **Copy last week's plan**, **Clear week**, **Print / Save as PDF**.

**Grid (desktop/tablet, width ≥ 900px)**
- Columns: 7 days. Column header shows weekday and date (e.g. `Mon` / `1 Dec`). Highlight today's column subtly.
- Rows: Breakfast, Lunch, Snacks, Dinner. Row labels fixed on the left.
- Each cell (cross-section) shows the meal title (bold) and details (smaller, muted, truncated to 2 lines). Empty cells show a faint `+`.
- Click a cell to edit.

**Phone layout (width < 900px)**
- Show **one day at a time**: a horizontal day selector (Mon–Sun chips with dates) at the top; swipe left/right to change day. Below it, four stacked cards (Breakfast, Lunch, Snacks, Dinner). Tap a card to edit.
- The week navigator stays above.

**Cell editor (popover on desktop, bottom sheet on phone)**
- Field 1: **Meal name**, a combobox with autocomplete from the Meals library (search as you type; favorites and recently used first).
- Field 2: **Details** (multiline, optional).
- Button: **Browse meals** opens the Meals side panel (see 8.3).
- Buttons: **Save**, **Clear**, **Cancel**. `Enter` saves, `Esc` cancels.
- Desktop only: "Copy to Daughter plan" / "Copy to Adults plan" button (copies this entry to the other plan for the same date and slot).
- **Auto-add to library:** if the typed name does not match an existing meal (case-insensitive), saving creates a new `Meal` automatically (with `suitableFor` = the current plan only, `category` = the slot) and links it via `mealId`. Show a small toast "Added 'Pasta bake' to your meals".
- If the chosen meal has linked ingredients, show a compact **availability hint** in the editor: e.g. `2 ingredients out: Cheese, Cream` (see 10.3).

### 8.3 Planner to Meals navigation: the Meal Picker side panel
The key idea: **the user never leaves the planner to pick a meal.**
- Opening **Browse meals** (from the cell editor) slides in a right-hand panel on desktop (full-screen sheet on phone).
- Panel content: search box, filter chips (`All`, `Favorites`, `Recent`, slot chips for Breakfast/Lunch/Snacks/Dinner, and the current plan), and a scrollable list of meals. Each row: name, notes preview, ★ favorite toggle, and an ingredient availability dot (green = all available / amber = some low / red = some out / none = no linked ingredients).
- Clicking a meal fills the cell and closes the panel.
- Footer button: **+ New meal** opens a quick add form inline.
- The full **Meals** page is for managing the library (edit, delete, bulk review).

### 8.4 Meals page (library)
- List/table with search, sort (A–Z, Recently used, Most used) and filters (Favorites, slot, suitable for Adults/Daughter).
- **Add meal** button opens a form: Name (required), Notes, Category (Breakfast/Lunch/Snacks/Dinner/Any), Suitable for (Adults, Daughter checkboxes), Favorite toggle, and **Ingredients** (optional multi-select of Pantry items, with the ability to type a new ingredient name that creates a new Pantry item).
- Edit and delete (soft delete with a confirm dialog). Deleting a meal does **not** remove past plan entries (they keep their `title`).
- Duplicate-name guard: warn if a meal with the same name (case-insensitive) exists.

### 8.5 Pantry page (ingredients at home)
- Items grouped by category (collapsible groups), with search.
- Each row: name, **status control** (segmented: In stock / Low / Out), a **"Buy" checkbox** (`needsToBuy`), optional quantity note.
- Behavior: setting status to **Out** automatically checks "Buy". Setting it back to **In stock** unchecks it. The user can still toggle "Buy" manually (e.g. for a Low item or an in-stock item they want more of).
- **Add item** inline at the top (name + category, then Enter). Categories are free text with suggestions (Vegetables, Fruit, Dairy, Meat & Fish, Bakery, Pantry, Frozen, Drinks, Household, Other).
- Filters: `All`, `Low`, `Out`, `To buy`.
- Visual status: subtle colored dot (green/amber/red) in addition to text (do not rely on color alone).

### 8.6 To Buy page
- Auto-generated list: all non-deleted pantry items where `needsToBuy === true` (status Out items are included via the rule above).
- Grouped by category. Each row has a tick box for "bought" (session-only visual check, stored in component state or local storage).
- **Add custom item** (one-off, not in Pantry), stored as a pantry item with `needsToBuy = true`.
- Actions:
  - **Copy to clipboard**: plain text, grouped, e.g.
    ```
    To Buy (1 Dec 2026)

    Dairy
    - Milk
    - Cheese

    Vegetables
    - Tomatoes (2 kg)
    ```
  - **Download .txt**
  - **Share** (use the Web Share API when available, mainly for phones)
  - **Mark ticked items as restocked**: sets status `in_stock` and `needsToBuy = false` for ticked items.
  - **Clear all flags** (with confirm).

### 8.7 Settings
- Week starts on (Monday/Sunday)
- Export data (JSON), Import data (JSON, with confirm and a choice of "Replace" or "Merge")
- App version, and a hint on how to install the app (PWA)

---

## 9. Interaction details

- **Autosave everywhere:** no global "Save" button; each edit persists immediately.
- **Keyboard support (laptop):** arrow keys move between cells in the grid, `Enter` opens editor, `Esc` closes, `Ctrl+P` prints.
- **Undo for destructive actions:** after Clear/Delete show a toast with **Undo** for ~6 seconds (soft delete makes this easy).
- **Empty states:** friendly one-line messages with an action button (e.g. "No meals yet. Add your first meal").
- **Loading:** local data is fast, so no spinners are needed for v1 (but keep async interfaces).

---

## 10. Business rules and logic

### 10.1 Week calculation
- `weekStart` = the first day of the week containing the selected date, based on `settings.weekStartsOn`. Use `date-fns` `startOfWeek(date, { weekStartsOn })`. Store as `YYYY-MM-DD` in local time (avoid UTC conversion bugs).
- Default selected week on open: the **current week**. If today is Sunday and weekStartsOn is Monday, show a gentle hint banner: "Planning next week? Go to next week" (this matches the Sunday-evening planning habit).

### 10.2 Copy last week
- Copies all non-deleted entries of the previous week (for the active plan) into the selected week, shifting `date` by +7 days. If the target week already has entries, ask: **Replace** or **Only fill empty cells**.

### 10.3 Ingredient availability (light linking)
- A meal's availability is derived from its linked pantry items:
  - `none` (no links) → no indicator
  - `ok` (all in stock) → green
  - `warn` (any low) → amber
  - `bad` (any out) → red
- Linking is **optional and informational**. It never blocks anything.
- In the cell editor and picker, list the out or low ingredient names.
- Provide a button in the cell editor hint: **"Add missing to To Buy"**, which sets `needsToBuy = true` for linked items that are out or low.

### 10.4 Meal usage tracking
- When a plan entry is saved with a `mealId`, set `meal.lastUsedAt` to the entry's date and increment `useCount` (only when the entry is new or its meal changed).

### 10.5 To Buy generation (pure function, unit tested)
```ts
function buildToBuyList(items: PantryItem[]): Record<string, PantryItem[]>
// filters deleted=false && needsToBuy=true, groups by category, sorts categories and names A-Z
function formatToBuyText(grouped: Record<string, PantryItem[]>, date: Date): string
```

---

## 11. Print and PDF

- **Print / Save as PDF** button on the Planner calls `window.print()`.
- Create a `@media print` stylesheet:
  - Landscape A4 (`@page { size: A4 landscape; margin: 10mm; }`).
  - Hide navigation, buttons, toasts, and panels.
  - Print title: `"{Adults|Daughter} meal plan: {week range}"`.
  - Grid with visible borders, readable 10–11pt font, no truncated text (show full details in print).
  - Black/white-friendly (no reliance on color).
- Option in the print menu: print **Adults**, **Daughter**, or **Both** (Both = two pages, one after the other, rendered in a hidden print-only container).
- The user saves a PDF via the browser's "Save as PDF" destination in the print dialog.

---

## 12. Visual design guidelines

Goal: **simple, calm, intuitive, friendly, not flashy.**

- **Look:** light theme, plenty of white space, soft neutral grays, **one** accent color (a muted green or teal works well for a food app). Optional dark mode via `prefers-color-scheme`.
- **Typography:** system font stack or Inter; base size 16px; clear hierarchy.
- **Shapes:** rounded corners (8px), subtle borders instead of heavy shadows.
- **Plan switch:** adults and daughter get a subtle accent difference (e.g. different tint on the header chip) so the user always knows which plan they are editing.
- **Status colors:** green / amber / red used as small dots, always paired with text.
- **Touch targets:** at least 44px on phone.
- **Accessibility:** proper labels, focus rings, keyboard navigable, color contrast AA.
- **Motion:** minimal (150ms transitions for panels only).

---

## 13. Suggested folder structure

```
/
├─ SPEC.md
├─ .github/copilot-instructions.md
├─ index.html
├─ vite.config.ts
├─ public/
│  └─ icons/ (PWA icons 192, 512)
└─ src/
   ├─ main.tsx
   ├─ App.tsx
   ├─ i18n/en.ts
   ├─ types/models.ts
   ├─ data/
   │  ├─ repositories.ts          # interfaces
   │  ├─ DataProvider.tsx         # context + useRepositories()
   │  ├─ hooks.ts                 # useLiveQuery-based hooks
   │  ├─ dexie/
   │  │  ├─ db.ts                 # Dexie schema
   │  │  ├─ mealRepo.ts
   │  │  ├─ pantryRepo.ts
   │  │  ├─ planRepo.ts
   │  │  └─ settingsRepo.ts
   │  └─ backup.ts                # export / import JSON
   ├─ lib/
   │  ├─ dates.ts                 # week helpers
   │  ├─ toBuy.ts                 # buildToBuyList, formatToBuyText
   │  └─ availability.ts          # meal availability logic
   ├─ features/
   │  ├─ planner/
   │  │  ├─ PlannerPage.tsx
   │  │  ├─ WeekGrid.tsx
   │  │  ├─ DayView.tsx           # phone layout
   │  │  ├─ CellEditor.tsx
   │  │  ├─ MealPickerPanel.tsx
   │  │  └─ PrintView.tsx
   │  ├─ meals/
   │  │  ├─ MealsPage.tsx
   │  │  └─ MealForm.tsx
   │  ├─ pantry/
   │  │  ├─ PantryPage.tsx
   │  │  └─ PantryRow.tsx
   │  ├─ tobuy/
   │  │  └─ ToBuyPage.tsx
   │  └─ settings/
   │     └─ SettingsPage.tsx
   ├─ components/                 # Button, Modal, BottomSheet, Toast, SegmentedControl, Combobox...
   └─ styles/print.css
```

---

## 14. Quality requirements

- TypeScript `strict` mode on, no `any`.
- ESLint configured (Vite's default is fine); Prettier optional.
- **Unit tests are required** for: `dates.ts` (week boundaries, both week-start settings), `toBuy.ts`, `availability.ts`, `copyWeek`, and the "auto-add meal on save" logic. Run with `npm test`.
- `npm run build` must succeed with no errors at the end of every phase.
- Works offline after first load (PWA).
- Lighthouse PWA and accessibility score ≥ 90 (check in Chrome DevTools → Lighthouse).
- Responsive from 360px wide phones up to wide desktops.

---

## 15. Implementation phases

**How to use:** for each phase, open Copilot Chat in **Agent mode**, attach `SPEC.md`, paste the prompt, approve its commands, then go through "Check it works" yourself in the browser. Only when everything passes: `git add .`, `git commit -m "Phase N done"`, `git push`. Every prompt implicitly ends with: *"Follow .github/copilot-instructions.md. Run the build and tests, then give me a manual test checklist."*

### Phase 0: Create the project
**Prompt:**
> Create a new Vite + React + TypeScript project in the current folder (do not create a sub-folder). Add Tailwind CSS using the current official Vite installation method, React Router, date-fns, dexie, dexie-react-hooks, Vitest and fake-indexeddb. Enable TypeScript strict mode. Add npm scripts `dev`, `build`, and `test`. Replace the default Vite demo content with a page that just says "Family Meal Planner". Add a `.gitignore` that ignores `node_modules` and build output.

**Check it works:**
- `npm run dev` starts and the browser shows "Family Meal Planner" with no errors.
- `npm run build` finishes without errors.
- `npm test` runs (it may say there are no tests yet; that's fine).

### Phase 1: Navigation shell and folder structure
**Prompt:**
> Create the folder structure from SPEC.md section 13 with placeholder files. Set up HashRouter with routes: Planner (home), Meals, Pantry, To Buy, Settings. Build the global layout from SPEC.md 8.1: a top navigation bar on wide screens and a bottom tab bar on phone-sized screens. Each page just shows its title for now. Use the visual guidelines in section 12. Put UI text in `src/i18n/en.ts`.

**Check it works:**
- Clicking each navigation item shows that page's title and the address changes (e.g. `#/meals`).
- Make the browser window narrow (or press `F12` and click the phone icon): the navigation moves to the bottom.
- The look is clean and calm.

### Phase 2: Data models and storage
**Prompt:**
> Implement `src/types/models.ts` from SPEC.md section 7 and the repository interfaces from section 6.2. Implement the Dexie database and all four repositories in `src/data/dexie/`. Every upsert must set `updatedAt` (and `createdAt` for new records) and `deleted: false` for new records; `remove` must soft delete. Create `DataProvider` and `useRepositories()`. Do not build any screens yet. Write unit tests with fake-indexeddb for each repository (create, update, soft delete, list excludes deleted, `findByName` is case-insensitive, `copyWeek` in both modes).

**Check it works:**
- `npm test` passes and shows tests for each repository.
- `npm run build` passes.
- The app still opens as before.

### Phase 3: Week logic and Planner header
**Prompt:**
> Implement `src/lib/dates.ts`: getting the weekStart for a date based on weekStartsOn (0 or 1), the list of 7 days of a week, formatting a week range label, and adding or subtracting weeks. Use local time and 'YYYY-MM-DD' strings. Write unit tests including week boundaries, month and year changes, and both week-start settings. Then build the Planner header from SPEC.md 8.2: the Adults/Daughter segmented control (remember the last choice via the settings repository), the week navigator with Previous, Next, Today and a date picker, and the Sunday hint banner from SPEC.md 10.1. No grid yet; show the selected week range and plan name as text.

**Check it works:**
- Next/Previous change the week label correctly, including across a month or year change.
- Today returns to the current week; the date picker jumps to the chosen week.
- Switching Adults/Daughter works and is remembered after refreshing the page.
- `npm test` passes.

### Phase 4: Weekly grid (view only)
**Prompt:**
> Build `WeekGrid` for wide screens per SPEC.md 8.2: 7 day columns with weekday and date, 4 rows (Breakfast, Lunch, Snacks, Dinner), today's column subtly highlighted, empty cells showing a faint "+". Create `src/data/hooks.ts` with a `useWeekEntries(weekStart, plan)` hook using `useLiveQuery`, and show existing entries (title bold, details muted and truncated to 2 lines). For now, to test, add a temporary developer-only button that inserts a few sample entries into the current week. Do not build editing yet.

**Check it works:**
- The grid shows the correct 7 dates for the selected week.
- Click the temporary button: sample meals appear in the right cells for the active plan; Adults and Daughter show separate content.
- Navigating weeks shows empty grids for weeks without entries; coming back shows the entries again.
- Refreshing the page keeps the data.

### Phase 5: Editing cells (laptop)
**Prompt:**
> Build `CellEditor` per SPEC.md 8.2 as a popover on wide screens: meal name and details fields, Save, Clear, Cancel, Enter saves, Esc cancels. Saving creates or updates the single PlanEntry for that date, plan and slot; Clear soft deletes it and shows an Undo toast for 6 seconds. Create the reusable Toast component. Remove the temporary developer button from Phase 4. Do not add autocomplete or the meal library yet.

**Check it works:**
- Click an empty cell, type a meal name and details, press Enter: it appears in the cell.
- Click a filled cell, change it, save: it updates. Clear removes it, and Undo within a few seconds brings it back.
- Esc closes without saving. Data survives a page refresh.

### Phase 6: Phone layout for the planner
**Prompt:**
> Build `DayView` for screens narrower than 900px per SPEC.md 8.2: a horizontal row of day chips (Mon–Sun with dates) at the top, swipe left/right to change day, and four stacked cards for Breakfast, Lunch, Snacks, Dinner. Tapping a card opens the CellEditor as a bottom sheet (full-width, slides up) with large touch targets (at least 44px). Default to today's day if it is in the selected week. Keep the week navigator and plan switch above.

**Check it works** (use browser phone mode `F12`, or `npm run dev -- --host` and open the Network address on your phone):
- You see one day at a time; tapping chips and swiping both change the day.
- Tapping a card opens a bottom sheet; saving updates the card.
- Entries made on the laptop-sized grid appear in the phone layout and vice versa (same browser).

### Phase 7: Meal library and auto-add
**Prompt:**
> Build the Meals page and MealForm per SPEC.md 8.4 (without the ingredients field for now): search, sort, filters, add, edit, soft delete with confirm and Undo, and a duplicate-name warning. In the CellEditor, turn the meal name field into an autocomplete combobox using the library (favorites and recently used first). When a name that does not exist in the library is saved, create a new Meal automatically (suitableFor = current plan, category = the slot), link it via mealId, and show the toast "Added '<name>' to your meals". Implement usage tracking from SPEC.md 10.4. Write unit tests for the auto-add logic and the usage tracking.

**Check it works:**
- Type a brand new meal in a cell and save: it shows up on the Meals page.
- Type the same meal (different capitalization) in another cell: no duplicate is created.
- In the Meals page add, edit, favorite and delete a meal; Undo works.
- The autocomplete suggests existing meals while typing.
- `npm test` passes.

### Phase 8: Meal picker side panel
**Prompt:**
> Build `MealPickerPanel` per SPEC.md 8.3: opened by a "Browse meals" button in the CellEditor; slides in from the right on wide screens and is a full-screen sheet on phone. Include search, filter chips (All, Favorites, Recent, the four slots), a favorite star toggle, and a "+ New meal" quick form. Clicking a meal fills the cell and closes the panel.

**Check it works:**
- From a cell, click Browse meals, search, click a meal: the cell is filled and the panel closes.
- Favorite toggling and "+ New meal" work from inside the panel.
- It works in phone mode too.

### Phase 9: Pantry
**Prompt:**
> Build the Pantry page per SPEC.md 8.5: items grouped by category (collapsible), search, filters (All, Low, Out, To buy), inline add (name + category, Enter to add), status segmented control (In stock / Low / Out), Buy checkbox, and optional quantity note. Setting status to Out auto-checks Buy; setting to In stock unchecks it. Status shown with colored dot plus text. Soft delete with Undo. Add unit tests for the status/Buy rule.

**Check it works:**
- Add three items in different categories; they are grouped correctly.
- Set one to Out: Buy gets ticked automatically. Set it to In stock: Buy unticks.
- Filters and search work. Refresh keeps everything.

### Phase 10: To Buy list
**Prompt:**
> Implement `src/lib/toBuy.ts` (`buildToBuyList`, `formatToBuyText` per SPEC.md 10.5) with unit tests. Build the To Buy page per SPEC.md 8.6: grouped list, tick boxes, add custom item, Copy to clipboard, Download .txt, Share (Web Share API when available), "Mark ticked as restocked", and "Clear all flags" with confirm. Show a count badge on the To Buy navigation item.

**Check it works:**
- Items flagged in the Pantry appear in To Buy, grouped by category.
- Copy, then paste into Notepad: the text looks like the example in the spec.
- Download .txt gives a readable file.
- Tick items, click "Mark ticked as restocked": they disappear and are In stock in the Pantry.
- The badge number matches the list.
- `npm test` passes.

### Phase 11: Light ingredient linking
**Prompt:**
> Add the optional Ingredients multi-select to MealForm (with the ability to type a new ingredient that creates a Pantry item). Implement `src/lib/availability.ts` per SPEC.md 10.3 with unit tests. Show availability dots in the Meals page and MealPickerPanel, and the availability hint with the "Add missing to To Buy" button in the CellEditor. This is informational only and must never block saving.

**Check it works:**
- Add a meal with two ingredients, set one to Out in the Pantry: the meal shows a red dot and the hint names the missing ingredient.
- Click "Add missing to To Buy": the ingredient appears on the To Buy list.
- Meals with no ingredients show no dot and work as before.
- `npm test` passes.

### Phase 12: Week tools
**Prompt:**
> Implement "Copy last week's plan" (with the Replace / Only fill empty cells choice) and "Clear week" (with confirm and Undo) in the Planner actions menu, per SPEC.md 10.2. Also add the "Copy to Daughter plan / Copy to Adults plan" button in the desktop CellEditor. Make sure unit tests cover copyWeek in both modes and date shifting by +7 days.

**Check it works:**
- Fill a week, go to next week, use Copy last week: all meals appear on the correct shifted dates.
- Try it again on a partly filled week with both options.
- Clear week empties the grid; Undo restores it.
- `npm test` passes.

### Phase 13: Print / PDF
**Prompt:**
> Implement printing per SPEC.md section 11: a Print button in the Planner actions menu offering Adults, Daughter or Both; a print-only view with `@media print` styles (landscape A4, hidden navigation and buttons, a title with plan name and week range, visible borders, full text without truncation, black-and-white friendly). "Both" prints two pages.

**Check it works:**
- Click Print → Adults: the print preview shows a clean landscape grid on one page with the title and dates, and none of the app buttons.
- In the print dialog choose "Save as PDF" and open the PDF: it looks right.
- Try Daughter and Both.

### Phase 14: Settings and backup
**Prompt:**
> Build the Settings page per SPEC.md 8.7: week starts on (Monday/Sunday, applied immediately everywhere), Export data to a JSON file, Import data from a JSON file with a choice of Replace or Merge (with confirm), and the app version. Implement `src/data/backup.ts` with unit tests for an export → import roundtrip.

**Check it works:**
- Change the week start to Sunday: the grid columns and week range update.
- Export a file, clear the site data in the browser (or use another browser profile), import the file: all meals, pantry and plans return.
- `npm test` passes.

### Phase 15: PWA, polish and deployment
**Prompt:**
> Add `vite-plugin-pwa` with a manifest (name "Family Meal Planner", icons 192 and 512, theme color matching the accent color) so the app is installable and works offline. Do an accessibility pass (labels, focus states, keyboard navigation in the grid per SPEC.md section 9, color contrast). Add friendly empty states everywhere. Then create a GitHub Actions workflow that builds and deploys the site to GitHub Pages, set the correct base path, and give me step-by-step instructions (including the GitHub settings to click) to turn on Pages for this repository.

**Check it works:**
- The live GitHub Pages address opens the app.
- On your phone: open the address → browser menu → "Add to Home screen" / "Install app".
- Turn on airplane mode and reopen the installed app: it still works.
- Chrome DevTools → Lighthouse shows PWA and Accessibility scores of 90 or more.

---

## 16. When you get stuck

| Situation | What to do |
|---|---|
| An error appears in the terminal or browser | Copy the **full** error text and paste it into Copilot: "I get this error after Phase N. Fix it without changing anything else." |
| The page is blank | Press `F12` → Console tab, copy the red error text into Copilot. |
| Something looks wrong (layout) | Take a screenshot, attach it to the chat, and describe what you expected. |
| Copilot changed things you didn't ask for | Undo everything back to the last save point: `git restore .` (discards uncommitted changes), then re-run the phase with a more specific prompt. |
| Copilot keeps making it worse | Stop. Run `git restore .`, start a **new** chat, attach `SPEC.md`, and give a smaller version of the task (one screen or one behavior). |
| You want to go back to an earlier working version | `git log --oneline` to list save points, then ask Copilot "How do I safely go back to commit <id>?" before doing anything. |
| A command isn't recognized (`npm`, `git`) | Close and reopen PowerShell/VS Code after installing; check section 3.1. |
| `npm` is blocked by a script error | See the execution policy command in section 3.5. |
| You don't understand what Copilot did | Ask: "Explain what you changed in simple terms, without code." |
| Tests fail | Ask: "Run `npm test`, explain which test fails and why, then fix the code (not the test) unless the test is wrong." |

**Golden rule:** commit often. A commit after every working phase means you can never lose more than one phase of work.

---

## 17. Future: shared online sync (not in v1)

When ready to let both of you edit the same data from different devices:

1. **Backend:** Supabase (Postgres + Auth + Realtime) is the recommended option. Create tables mirroring section 7 with a `household_id` column on each, and Row Level Security so only household members can read or write.
2. **Auth:** email magic link for two users in one household.
3. **Implementation:** create `src/data/supabase/` with the same repository interfaces. Keep Dexie as an offline cache and sync on reconnect using `updatedAt` (last-write-wins is acceptable for a two-person household), and use soft delete flags to propagate deletions.
4. **Realtime:** subscribe to table changes so edits made on the phone appear on the laptop instantly.
5. **Migration:** a one-time "Upload my local data" using the existing JSON export format.

Because the model already uses UUIDs, `updatedAt` and soft deletes, this should not require UI changes. Treat it as its own project with its own phases (set up Supabase project and tables → implement repositories → add login → add realtime → migrate local data), and use the same one-phase-at-a-time routine with Copilot.

---

## 18. Acceptance criteria (v1 done when…)

- [ ] I can switch between Adults and Daughter plans and each has its own 7-day × 4-meal grid with the correct dates.
- [ ] I can move to previous and future weeks and see saved plans; "Today" returns to the current week.
- [ ] Typing a new meal name in a cell saves it and adds it to the Meals library automatically.
- [ ] I can pick a meal from a side panel without leaving the planner.
- [ ] I can copy last week's plan into the current week.
- [ ] The Planner is usable on a phone (one day at a time) and on a laptop (full grid).
- [ ] I can add pantry items, set In stock/Low/Out, and tick "Buy"; marking Out auto-ticks Buy.
- [ ] The To Buy list shows grouped items and can be copied to clipboard and downloaded as `.txt`.
- [ ] Meals can optionally link to ingredients and show availability hints.
- [ ] Print produces a clean landscape A4 plan that can be saved as PDF.
- [ ] Data can be exported and imported as JSON.
- [ ] The app installs as a PWA and works offline.
- [ ] `npm run build` and `npm test` both pass.
