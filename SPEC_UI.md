# Addendum: Compact Phone Layout (UI refresh)

> **What this is:** an addendum to `SPEC.md`, `SPEC_DISHES.md` and `SPEC_SYNC.md`. It changes **only how the app looks and uses space on phones**, so you scroll and tap less. No data, database or behavior changes (except the small interaction changes listed here). Where this file and the older specs disagree about phone layout, **this file wins**.
>
> **How to use it:** put this file in the project root with the other specs. In Copilot Chat (Agent mode) attach this file (and `SPEC.md` for context), then work through section 8 one phase at a time (prompt → approve commands → test on your real phone → commit), like before.
>
> **Scope rule:** every change here applies **below 900px width** (the existing phone breakpoint). The laptop layout (900px and wider) must look **exactly as it does today**. Laptop improvements can be a later round once you've sent laptop screenshots.

---

## 1. What the screenshots show (why you scroll so much)

| Screen | Problem | Effect |
|---|---|---|
| All pages | Big page title (about 36px) under a tall header, plus large paddings | About 150px lost before any content |
| Bottom bar | The "To Buy" tab: the icon is cut off at the top and the count sits **under** the label and is cut off at the bottom | Looks broken, hard to tap |
| Pantry | Each item takes about 300px: name, then the category repeated (already in the group header), then three status buttons, then Buy + note field + Remove | Only 2 items visible per screen |
| Pantry | "Add item" form (name, category, button) is always open at the top | About 450px before the list |
| Planner | Week range shown twice, a separate date box, "Swipe left or right..." hint, and "No dish planned" cards of about 115px each | A single day doesn't fit one screen |
| Dishes | Filter card (search, sort, slot, plan, favorites) is about 450px, and each dish card is about 150px with three buttons | 3 dishes per screen |
| To Buy | Add-item form and 4 action buttons come **before** the list | The actual list is below the fold |
| Editor sheet | Suggestion list can run behind the keyboard | Hard to pick a suggestion |
| Keyboards | The Enter key shows "Next" or "Go" instead of a clear action | Slightly confusing |

---

## 2. Design principles (phones)

1. **The list is the screen.** Forms and filters are small, collapsed or in sheets; content comes first.
2. **One row = one thing, 48 to 56px tall.** Use rows with hairline separators inside a group, not a separate card per item.
3. **Say things once.** No repeated labels (category in every row, week range twice, page title twice).
4. **Thumb-friendly:** all tap targets at least 44px; the main actions at the bottom or in the top bar, never in the middle of long scrolling content.
5. **Forms open in bottom sheets** with **Cancel | Title | Save** in the sheet header (already in place for the planner editor; reuse it everywhere).
6. **Calm and simple:** same colors, same green accent, no new decoration.

### Size tokens (phones)

| Item | Value |
|---|---|
| Base text and **all inputs, selects, textareas** | 16px (prevents iPhone auto-zoom) |
| Secondary text | 13px, muted color |
| Top bar height | 48px (plus the top safe-area inset in installed/standalone mode) |
| Page title (inside the top bar) | 20px, medium weight |
| Row minimum height | 52px (list rows), 56px (planner slot rows) |
| Group header | 32px, 12 to 13px muted text |
| Screen side padding | 12px |
| Bottom bar | 56px plus `env(safe-area-inset-bottom)` |
| Radius | 8px controls, 12px groups |

---

## 3. Shared pieces (build once, reuse everywhere)

### 3.1 App top bar (phone)
- Left: the **page title** (Planner, Dishes, Pantry, To Buy, Settings).
- Right: an optional **page action slot** (for example a "+" button), then the **live dot** and the **settings icon**.
- The big page `h1` that exists today is **hidden on phones** (keep it on laptop).
- **Live status** is a small colored dot only (green live, amber reconnecting, grey offline) with an accessible label; the full text stays in Settings.
- Component idea: `PageHeader` (props: `title`, `actions`) that renders into the top bar on phone and as the normal header on laptop.

### 3.2 Bottom navigation (phone)
- Four tabs: Planner, Dishes, Pantry, To Buy.
- Height 56px plus bottom safe area; icon above a 11 to 12px label; whole tab is the tap target.
- The **To Buy count is a small round badge at the top-right of the cart icon** (hidden when 0), never a line under the label. Nothing may be clipped.

### 3.3 Bottom sheet (already exists, reuse)
- Header: **Cancel** (left), **title** (center), **Save/Add** (right). Body scrolls. Height at most 100dvh, fully usable with the keyboard open.
- Inputs use `enterKeyHint`: `done` where Enter saves and closes, `go` or `next` only where it really moves on.

### 3.4 List row and status pill
- `ListRow`: min-height 52px, 12px side padding, hairline bottom border, main text 16px medium, optional second line 13px muted.
- `StatusPill`: small rounded pill (In stock = green tint, Low = amber tint, Out = red tint) with **text** (not color alone), minimum tap area 44px high.

### 3.5 Chip bar
- A single horizontal row of chips (36px high), horizontally scrollable, no wrapping. Chips that need choices (slot, plan, sort) open a **small bottom sheet with radio options** (do not use native `<select>` at a small font size, because iOS zooms).

---

## 4. Screen specifications (phone)

### 4.1 Pantry
**Top bar:** title "Pantry", action slot: **+** (opens the Add sheet).

**Under the top bar (sticky):** a search field (16px, 44px high) and, below it, the chip bar `All | Low | Out | To buy`.

**List:** items grouped by category with a **slim collapsible group header** (name left, item count right, tap to collapse; collapsed state remembered per device). The category name is **not** repeated inside rows.

**Row (one line, two only when there is a quantity note):**

```
[ Milk                      ] [ Out ] [ ☑ ]
[ 2 cartons (muted, optional) ]
  name (flexible)           status   Buy
```

- **Status pill:** tap cycles **In stock → Low → Out → In stock**. Existing rule stays: switching to Out ticks Buy; switching to In stock unticks it. Show a short toast "Milk is now Out" with **Undo**.
- **Buy checkbox:** 44px tap target on the right.
- **Tap the name** to open the **Edit item sheet**: name, category (picker), quantity note, status (3 segmented buttons), Buy, and **Remove** (red, at the bottom, with confirm/Undo as today).
- Expected result: about 10 to 12 items visible on the first screen.

**Add item sheet** (from the "+"): fields Name and Category (picker listing existing categories, last used preselected). Header: Cancel | Add item | **Add**. Pressing Enter or **Add** adds the item, **keeps the sheet open**, clears the name, keeps the category, refocuses the name field and shows a toast "Added Milk", so you can enter many items quickly. When done, tap Cancel (it reads **Done** after at least one item was added).

### 4.2 Planner
**Top bar:** title "Planner". (Plan switch and week navigation sit below, not in the top bar.)

**Header block (2 compact rows):**
1. Row 1: the **Adults | Daughter** segmented control (takes the available width) and a **⋯** button (Copy last week, Clear week, Print / Save as PDF, Today).
2. Row 2: `‹  Dec 28 – Jan 3, 2027  ›`. Tapping the date range opens the date picker. A small **Today** link appears at the right only when you're not on the current week.
- **Removed on phone:** the duplicate "Adults · date range" line, the separate date box, the "Swipe left or right..." text (show it once as a first-time hint, then never again; remember in `localStorage`).

**Day chips:** 7 chips (weekday + date) in one row, sticky under the header, today and selected states clear. Swiping the list changes the day, as today.

**Slot rows (replaces the four tall cards):** four rows, each with a fixed-width label column on the left (Breakfast, Lunch, Snacks, Dinner; 13px muted) and the dishes on the right (16px medium, one per line, details in 13px muted below the dish). Empty slots show a muted **+ Add** (the whole row is tappable). Row min-height 56px. The availability dot (red/amber) sits at the right edge. Tapping a row opens the existing editor sheet.

**Goal:** the header, day chips and a full day with a few dishes fit on one 390 x 844 screen without scrolling.

### 4.3 Dishes
**Top bar:** title "Dishes", action slot: **+** (opens the Add dish sheet).

**Under the top bar (sticky):** search field, then a chip bar: `★ Favorites` (toggle), `Slot ▾`, `Plan ▾`, `A–Z ▾` (sort). A chip shows its current value when set (for example `Slot: Dinner`) and a small dot or highlight when a filter is active. Chips open radio-option sheets (section 3.5).

**Row:** dish name (16px medium) with the availability dot if any; second line 13px muted `Breakfast · Adults · Used 2 times`; the **star** toggle at the right (44px target). **Tap the row** to open the existing Edit dish sheet, where **Delete** lives (red, at the bottom, with confirm/Undo). The separate "Edit dish" and "Delete" text buttons on every row are removed.

Expected result: about 8 dishes visible on the first screen.

### 4.4 To Buy
**Top bar:** title "To Buy", action slot: **Copy** icon button (copies the list to the clipboard) and a **⋯** menu with: Download .txt, Share (when available), Mark ticked as restocked, Clear all flags (with confirm).

**List first:** directly under the top bar:
- A one-line **Add item** input ("Add item...", 16px) with a **+** button; the category defaults to "Other" and can be changed through a small category chip next to the field that opens the picker sheet.
- Then the list grouped by category (slim group headers as in Pantry).

**Row:** min-height 52px, a large checkbox on the left (44px target), item name, optional quantity note. **Ticked items dim and get a line-through and move to the bottom of their group.**

**Sticky action bar:** when at least one item is ticked, a bar appears just above the bottom navigation: **Mark N as restocked** (the one primary button on this screen).

**Empty state:** one short line, no big dashed box.

### 4.5 Settings and other pages
- Settings gets the compact top bar and sheet-style editing where it already has forms; otherwise it stays as it is.
- Keep the print view and the laptop views untouched.

---

## 5. Interaction details

- **Autocomplete in the editor sheet:** show at most 4 suggestions at a time, scrolling inside the list; the list's height is limited to the space visible above the keyboard (use `window.visualViewport`); when the field is focused, scroll it into view. Suggestions must never end up behind the keyboard.
- **No double-tap zoom:** `touch-action: manipulation` on buttons and rows; do not disable pinch zoom.
- **No horizontal scrolling of the page** at 360px. Chip bars may scroll horizontally inside their own container.
- **Undo toasts** appear above the bottom navigation, never behind it, and are not hidden by the keyboard.
- **Safe areas:** top bar respects the top inset in standalone mode; bottom bar and sticky action bars respect the bottom inset.

---

## 6. Out of scope (for now)
- Laptop layout changes (send laptop screenshots first).
- New features, new colors or dark mode changes.
- Swipe-to-delete gestures (can come later).

---

## 7. Quality requirements
- `npm run build` and `npm test` pass at the end of every phase.
- No visual change at 900px width and above (compare before and after).
- Test on a real iPhone (Safari and, if you use it, the installed app) and a real Android phone; test with the keyboard open.
- All tap targets at least 44px; text contrast stays readable; every control keeps its accessible label.

---

## 8. Implementation phases

**Routine:** Copilot Chat in **Agent mode** → attach `SPEC_UI.md` (and `SPEC.md`) → paste the prompt → approve commands → test on your phone (`npm run dev -- --host`, open the "Network" address on the phone) → commit:
```powershell
git add .
git commit -m "UI phase N done"
git push -u origin ui-compact
```
Every prompt implicitly ends with: *"Follow .github/copilot-instructions.md. Apply changes only below 900px width; the layout at 900px and wider must not change. Run the build and tests, then give me a manual test checklist."*

### Phase 0: Preparation
Make sure your earlier mobile fixes are committed, then create a branch:
```powershell
git status
git add .
git commit -m "Mobile fixes: safe area, zoom, sheets"
git checkout -b ui-compact
```
**Check it works:** `git branch` shows `* ui-compact`.

### Phase 1: Shared shell (top bar, navigation, tokens)
**Prompt:**
> Read SPEC_UI.md sections 2, 3 and 5. Below 900px width only: (1) create a `PageHeader` component (title + optional actions slot) that renders a 48px top bar with the page title on the left and the actions slot, a live-status dot (dot only, with an accessible label showing the text) and the settings icon on the right; hide the big page `h1` on phones but keep today's header on 900px and wider; use it on Planner, Dishes, Pantry, To Buy and Settings. (2) Fix the bottom navigation: 56px plus `env(safe-area-inset-bottom)`, icon above a 12px label, the To Buy count as a small round badge at the top-right of the cart icon (hidden when 0), nothing clipped, whole tab is the tap target. (3) Add the phone size tokens from section 2 as shared CSS variables or Tailwind classes and reduce the page paddings to 12px. (4) Make sure the toast container sits above the bottom navigation. (5) Add `enterKeyHint` to inputs in the existing editor sheets (`done` where Enter saves). Do not change page content yet.

**Check it works** (on your phone):
- Every page has a slim top bar with its title; the large page title is gone.
- The To Buy tab shows the icon with a small round count badge; nothing is cut off; the bar clears the iPhone home bar.
- On a laptop-width window everything looks as before.

### Phase 2: Pantry
**Prompt:**
> Read SPEC_UI.md section 4.1 and 3.3 to 3.5. Rebuild the Pantry page for phones (below 900px only; keep the laptop layout as is): "+" in the top bar actions slot opening an Add item bottom sheet (Name, Category picker with existing categories, last used category preselected; Enter or Add adds the item, keeps the sheet open, clears the name, refocuses it and shows a toast "Added <name>"; the left button reads Cancel, or Done after at least one item was added); a sticky search field and chip bar (All, Low, Out, To buy); collapsible slim category group headers with item counts (remember collapsed state per device in `localStorage`); and compact rows with the item name (plus an optional muted quantity note line), a tappable status pill that cycles In stock, Low, Out (keep the existing rule that Out ticks Buy and In stock unticks it, show a toast with Undo), and a 44px Buy checkbox on the right. Tapping the name opens an Edit item bottom sheet with name, category, quantity note, status buttons, Buy and a red Remove button at the bottom (with the existing confirm or Undo). Do not repeat the category inside rows. All inputs 16px.

**Check it works:**
- You see about 10 to 12 items on the first screen, with the category shown once per group.
- Tapping a status pill cycles it; setting Out ticks Buy; the toast Undo works.
- "+" adds several items in a row without closing the sheet; Done closes it.
- Tap a name: edit, change quantity note, Remove works.
- Search and chips work; collapsed groups stay collapsed after a reload.
- Nothing zooms when typing on iPhone.

### Phase 3: Planner
**Prompt:**
> Read SPEC_UI.md section 4.2. Rework only the phone planner header and day view (below 900px): row 1 with the Adults | Daughter segmented control and a "⋯" menu (Copy last week, Clear week, Print / Save as PDF, Today); row 2 with `‹ date range ›` where tapping the range opens the date picker and a small "Today" link shows at the right only when not on the current week; remove the duplicate date-range line, the separate date box and the permanent swipe hint (show the hint once, remember in `localStorage`); sticky 7-day chip row; and replace the four tall slot cards with four compact slot rows (fixed-width label column on the left, dishes on the right with details as muted second lines, "+ Add" for empty slots, availability dot at the right, min-height 56px, whole row tappable to open the existing editor sheet). Keep swipe between days and all existing behavior.

**Check it works:**
- Header plus day chips plus a full day with a few dishes fit on one screen without scrolling.
- Week range and date picker work; the Today link appears only on other weeks.
- Tapping an empty row opens the editor; saving shows the dishes in the row; the availability dot still shows.
- Swiping still changes the day; the hint shows only the first time.

### Phase 4: Dishes
**Prompt:**
> Read SPEC_UI.md section 4.3 and 3.5. Rework the Dishes page for phones (below 900px): "+" in the top bar actions slot opening the Add dish sheet; sticky search field and a chip bar with a Favorites toggle and Slot, Plan and Sort chips that open small bottom sheets with radio options (do not use native selects at small font sizes), and chips showing their current value or an active marker; compact rows (name with availability dot, muted second line with slot, plan and usage, star toggle on the right with a 44px target); tapping a row opens the existing Edit dish sheet where a red Delete button (with the existing confirm or Undo) is placed at the bottom; remove the separate Edit and Delete buttons from rows.

**Check it works:**
- About 8 dishes are visible on the first screen.
- Each filter chip opens its options and the list updates; active filters are visible; Favorites toggles.
- Tap a row: edit works; Delete is inside the sheet; Undo works.
- The star toggles favorites without opening the sheet.

### Phase 5: To Buy
**Prompt:**
> Read SPEC_UI.md section 4.4. Rework the To Buy page for phones (below 900px): top bar action slot with a Copy button and a "⋯" menu (Download .txt, Share when available, Mark ticked as restocked, Clear all flags with confirm); a one-line "Add item" input with a "+" button directly above the list (category defaults to Other, with a small category chip that opens a picker sheet); the list grouped by category with slim group headers; rows of 52px with a large 44px-target checkbox, the name and an optional quantity note; ticked items dimmed with a line-through and moved to the bottom of their group; a sticky action bar above the bottom navigation that appears when at least one item is ticked with the single primary button "Mark N as restocked"; and a short one-line empty state. Keep the shared "bought" tick behavior working.

**Check it works:**
- The list is visible immediately without scrolling past forms.
- Ticking items dims them and shows the "Mark N as restocked" bar; pressing it restocks them.
- Copy puts the grouped list in the clipboard; the "⋯" menu items work.
- Ticks appear on a second device live.

### Phase 6: Keyboard and autocomplete polish, regression check
**Prompt:**
> Read SPEC_UI.md section 5. In the dish autocomplete inside the planner editor sheet: show at most 4 suggestions at a time, limit the list height to the space visible above the keyboard using `window.visualViewport`, scroll the focused field into view, and make sure suggestions never end up behind the keyboard on iPhone and Android. Check that all inputs, selects and textareas are at least 16px on phones, that no element makes the page scroll horizontally at 360px width, that toasts and sticky bars are never hidden by the bottom navigation or the keyboard, and that every tap target on phones is at least 44px. Then compare the layout at 900px and wider with the previous version and fix any unintended change.

**Check it works:**
- Typing in the editor on iPhone and Android: suggestions are fully visible above the keyboard.
- No zooming when focusing any field; no sideways sliding of the page.
- A laptop-width window looks like before.

### Phase 7: Merge
```powershell
git checkout main
git merge ui-compact
git push
```
Wait for the deployment, hard refresh (`Ctrl+F5`); on phones close and reopen the installed app (or reload twice) to pick up the new version.

---

## 9. When you get stuck

The table in `SPEC.md` section 16 still applies. Extra cases:

| Situation | What to do |
|---|---|
| The laptop layout changed unexpectedly | Tell Copilot: "The layout at 900px and wider changed. Restrict this change to below 900px and restore the previous desktop styles." |
| Something is hidden behind the bottom bar | Ask Copilot to add bottom padding equal to the bar height plus the safe-area inset to the scrolling content, and to move sticky bars above the bar. |
| iPhone still zooms when tapping a field | A field is smaller than 16px. Send Copilot a screenshot and ask to set that field to 16px on phones. |
| A phase made things worse | `git restore .` returns to the last commit; re-run the phase with a smaller prompt (one screen at a time). |
| Screenshot problems | Take a screenshot on the phone, attach it to the Copilot chat, and describe what you expected. |

---

## 10. Acceptance criteria (phones, 390 x 844 as a reference)

- [ ] Every page has a 48px top bar with its title; the large page title is gone; the live status is a dot.
- [ ] The bottom bar clears the iPhone home bar, nothing is clipped, and the To Buy badge sits on the cart icon.
- [ ] Pantry shows at least 8 items on the first screen; items can be changed with one tap on the status pill and one tap on the Buy checkbox.
- [ ] Items are added from a "+" sheet that stays open for several entries.
- [ ] The Planner header takes two compact rows, and a whole day fits on one screen.
- [ ] Dishes shows at least 6 dishes on the first screen and edit/delete are inside the edit sheet.
- [ ] To Buy shows the list first, has one primary action ("Mark N as restocked") when items are ticked, and Copy is one tap.
- [ ] No page zooms when focusing a field, and the page never scrolls sideways.
- [ ] Save/Cancel are always visible in sheets, with the keyboard open.
- [ ] The laptop layout (900px and wider) is unchanged.
- [ ] `npm run build` and `npm test` pass.
