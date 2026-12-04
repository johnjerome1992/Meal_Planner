# Project rules for Copilot
- This project is a Family Meal Planner. The full specification is in SPEC.md. Follow it.
- Use React 18 + TypeScript (strict) + Vite + Tailwind CSS + Dexie (IndexedDB cache) + date-fns + React Router (HashRouter). Do not add other libraries without asking.
- Do not use Redux, Zustand or other state libraries. Use React state, Context, `useRemoteQuery`, and `changeBus` for Supabase data.
- The UI must never call Supabase or Dexie directly; domain data goes through the repository interfaces in src/data/repositories.ts. Use the cache helpers for the Dexie cache only.
- Never use `any`. Never hard-delete records; use the `deleted` flag.
- Only do the phase I ask for. Do not refactor or change files from earlier phases unless required, and tell me if you do.
- After making changes, run `npm run build` and `npm test` and fix any errors before telling me you are done.
- At the end of each phase, give me a short plain-language checklist of how to test it manually in the browser.
- The user is not a programmer: explain what you changed in simple terms, and give exact PowerShell commands when something must be run.
- Windows environment: use PowerShell-compatible commands.

# Dishes change (see SPEC_DISHES.md)
- SPEC_DISHES.md overrides SPEC.md where they differ.
- A meal slot cell (date + plan + slot) can contain MULTIPLE PlanEntry records (one per dish). Never assume one entry per cell, and never match entries by date+plan+slot when saving; match by id.
- In the UI the library items are called "Dishes". In code keep the existing names (Meal, mealId, MealsPage...). Do not rename code identifiers.
- There is no real data to preserve. If the database schema must change, change it directly; I will clear the browser's site data.

# Online sync (see SPEC_SYNC.md)
- SPEC_SYNC.md overrides the other specs where they differ.
- Data lives in Supabase. Use only the publishable (anon) key from env vars VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. NEVER use, ask for or commit the service_role/secret key, and never commit .env.local.
- The UI must never call Supabase directly; use the repository interfaces and hooks.
- All access control is done by RLS and the SQL functions in supabase/schema.sql. Do not weaken policies to make something work; tell me instead.
- Never hard-delete rows; use the deleted flag.
- Keep code identifiers (Meal, mealId, ...) as they are; the UI says "Dishes".