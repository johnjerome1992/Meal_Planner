import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { QueryNotice } from '../../components/QueryNotice'
import { useRepositories } from '../../data/DataProvider'
import { usePantryItems } from '../../data/hooks'
import type { Meal, MealSlot, PantryItem, PlanType } from '../../types/models'
import { en } from '../../i18n/en'
import { mealSlots } from '../planner/mealSlots'
import { createId } from '../../lib/id'
import { scrollFocusedFieldIntoView } from '../../lib/scrollFocusedField'

function isMealCategory(value: string): value is MealSlot | 'any' {
  return value === 'any' || mealSlots.some((item) => item.slot === value)
}

export function MealForm({
  meal,
  existingMeals,
  onCancel,
  onSave,
  onDelete,
}: {
  meal?: Meal
  existingMeals: Meal[]
  onCancel: () => void
  onSave: (meal: Meal) => Promise<void>
  onDelete?: () => void
}) {
  const { pantry } = useRepositories()
  const pantryQuery = usePantryItems()
  const pantryItems = pantryQuery.data
  const [name, setName] = useState(meal?.name ?? '')
  const [notes, setNotes] = useState(meal?.notes ?? '')
  const [category, setCategory] = useState<MealSlot | 'any'>(
    meal?.category ?? 'any',
  )
  const [suitableFor, setSuitableFor] = useState<PlanType[]>(
    meal?.suitableFor ?? ['adults', 'daughter'],
  )
  const [favorite, setFavorite] = useState(meal?.favorite ?? false)
  const [ingredientIds, setIngredientIds] = useState<string[]>(
    meal?.ingredientIds ?? [],
  )
  const [ingredientSearch, setIngredientSearch] = useState('')
  const [addingIngredient, setAddingIngredient] = useState(false)
  const [ingredientError, setIngredientError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const trimmedName = name.trim()
  const trimmedIngredientSearch = ingredientSearch.trim()
  const exactIngredient = (pantryItems ?? []).find(
    (item) =>
      item.name.toLowerCase() === trimmedIngredientSearch.toLowerCase(),
  )
  const visibleIngredients = (pantryItems ?? [])
    .filter(
      (item) =>
        !trimmedIngredientSearch ||
        item.name.toLowerCase().includes(trimmedIngredientSearch.toLowerCase()),
    )
    .sort((first, second) => first.name.localeCompare(second.name))
  const selectedIngredients = (pantryItems ?? []).filter((item) =>
    ingredientIds.includes(item.id),
  )
  const unavailableIngredientIds =
    pantryItems === undefined
      ? []
      : ingredientIds.filter(
          (id) => !selectedIngredients.some((item) => item.id === id),
        )
  const duplicate = existingMeals.find(
    (candidate) =>
      candidate.id !== meal?.id &&
      candidate.name.toLowerCase() === trimmedName.toLowerCase(),
  )

  function toggleSuitableFor(plan: PlanType) {
    setSuitableFor((current) =>
      current.includes(plan)
        ? current.filter((value) => value !== plan)
        : [...current, plan],
    )
  }

  function toggleIngredient(item: PantryItem) {
    setIngredientIds((current) =>
      current.includes(item.id)
        ? current.filter((id) => id !== item.id)
        : [...current, item.id],
    )
  }

  async function addIngredient() {
    if (
      addingIngredient ||
      !trimmedIngredientSearch ||
      exactIngredient ||
      pantryItems === undefined
    ) {
      return
    }

    setAddingIngredient(true)
    setIngredientError(undefined)
    const timestamp = new Date().toISOString()
    const item: PantryItem = {
      id: createId(),
      name: trimmedIngredientSearch,
      category: en.pantry.otherCategory,
      status: 'in_stock',
      needsToBuy: false,
      bought: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      deleted: false,
    }

    try {
      const savedItem = await pantry.upsert(item)
      setIngredientIds((current) => [...current, savedItem?.id ?? item.id])
      setIngredientSearch('')
    } catch {
      setIngredientError(en.meals.addIngredientError)
    } finally {
      setAddingIngredient(false)
    }
  }

  function handleIngredientKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key !== 'Enter' || !trimmedIngredientSearch) {
      return
    }

    event.preventDefault()
    if (exactIngredient) {
      toggleIngredient(exactIngredient)
    } else {
      void addIngredient()
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || addingIngredient || !trimmedName || duplicate) {
      return
    }

    setSaving(true)
    setError(undefined)
    const timestamp = new Date().toISOString()
    try {
      await onSave({
        id: meal?.id ?? createId(),
        name: trimmedName,
        notes: notes.trim() || undefined,
        category,
        suitableFor,
        favorite,
        ingredientIds,
        lastUsedAt: meal?.lastUsedAt,
        useCount: meal?.useCount ?? 0,
        createdAt: meal?.createdAt ?? timestamp,
        updatedAt: timestamp,
        deleted: false,
      })
    } catch {
      setError(en.meals.saveError)
      setSaving(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  const title = meal ? en.meals.editMeal : en.meals.newMeal

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/35 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] min-[900px]:items-center min-[900px]:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onCancel()
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="meal-form-title"
        className="flex h-[100dvh] max-h-[100dvh] w-full max-w-xl flex-col overflow-hidden bg-white shadow-xl min-[900px]:h-auto min-[900px]:max-h-[90dvh] min-[900px]:overflow-y-auto min-[900px]:rounded-2xl min-[900px]:p-6"
      >
        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-slate-200 px-3 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 min-[900px]:hidden">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
          >
            {en.meals.cancel}
          </button>
          <h2
            id="meal-form-title"
            className="max-w-[52vw] truncate text-center text-base font-semibold text-slate-900"
          >
            {title}
          </h2>
          <button
            type="submit"
            form="meal-form"
            disabled={
              saving ||
              addingIngredient ||
              !trimmedName ||
              Boolean(duplicate)
            }
            className="min-h-11 justify-self-end rounded-lg bg-[#426d4c] px-3 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {en.meals.save}
          </button>
        </header>
        <h2
          className="hidden text-xl font-semibold text-slate-900 min-[900px]:block"
        >
          {title}
        </h2>
        <form
          id="meal-form"
          className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] [scroll-padding-block:1rem] min-[900px]:mt-5 min-[900px]:flex-none min-[900px]:overflow-visible min-[900px]:p-0"
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
          onFocusCapture={(event) =>
            scrollFocusedFieldIntoView(event.target)
          }
        >
          <div>
            <label
              htmlFor="meal-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              <QueryNotice
                error={pantryQuery.error}
                onRetry={pantryQuery.refetch}
              />
              {en.meals.name}
            </label>
            <input
              id="meal-name"
              type="text"
              enterKeyHint="done"
              required
              autoFocus
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
            {duplicate && (
              <p role="alert" className="mt-1.5 text-sm font-medium text-amber-800">
                {en.meals.duplicateName(duplicate.name)}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="meal-notes"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {en.meals.notes}
            </label>
            <textarea
              id="meal-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.currentTarget.value)}
              className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
          </div>

          <div>
            <label
              htmlFor="meal-category"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {en.meals.category}
            </label>
            <select
              id="meal-category"
              value={category}
              onChange={(event) => {
                const value = event.currentTarget.value
                if (isMealCategory(value)) {
                  setCategory(value)
                }
              }}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              <option value="any">{en.meals.anyCategory}</option>
              {mealSlots.map(({ slot, label }) => (
                <option key={slot} value={slot}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">
              {en.meals.suitableFor}
            </legend>
            <div className="flex flex-wrap gap-4">
              {(['adults', 'daughter'] as const).map((plan) => (
                <label key={plan} className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={suitableFor.includes(plan)}
                    onChange={() => toggleSuitableFor(plan)}
                    className="size-4 accent-[#426d4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                  />
                  {plan === 'adults' ? en.meals.adults : en.meals.daughter}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={favorite}
              onChange={(event) => setFavorite(event.currentTarget.checked)}
              className="size-4 accent-[#426d4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
            {en.meals.favoriteToggle}
          </label>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">
              {en.meals.ingredients}
            </legend>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              {en.meals.ingredientsHelp}
            </p>

            {ingredientIds.length > 0 && (
              <ul
                aria-label={en.meals.selectedIngredients}
                className="mt-2 flex flex-wrap gap-2"
              >
                {selectedIngredients.map((item) => (
                  <li
                    key={item.id}
                    className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#eef4ed] py-1 pl-3 pr-1 text-sm text-[#355d3d]"
                  >
                    {item.name}
                    <button
                      type="button"
                      aria-label={en.meals.removeIngredient(item.name)}
                      onClick={() => toggleIngredient(item)}
                      className="grid size-7 place-items-center rounded-full hover:bg-[#dce9da] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#426d4c]"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
                {unavailableIngredientIds.map((id) => (
                  <li
                    key={id}
                    className="inline-flex min-h-9 items-center gap-1 rounded-full bg-slate-100 py-1 pl-3 pr-1 text-sm text-slate-600"
                  >
                    {en.meals.ingredientNotInPantry}
                    <button
                      type="button"
                      aria-label={en.meals.removeIngredient(
                        en.meals.ingredientNotInPantry,
                      )}
                      onClick={() =>
                        setIngredientIds((current) =>
                          current.filter((ingredientId) => ingredientId !== id),
                        )
                      }
                      className="grid size-7 place-items-center rounded-full hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#426d4c]"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <label className="mt-3 block">
              <span className="sr-only">{en.meals.searchIngredients}</span>
              <input
                type="text"
                enterKeyHint="done"
                autoComplete="off"
                value={ingredientSearch}
                placeholder={en.meals.searchIngredients}
                onChange={(event) => {
                  setIngredientSearch(event.currentTarget.value)
                  setIngredientError(undefined)
                }}
                onKeyDown={handleIngredientKeyDown}
                className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
              />
            </label>

            {pantryItems === undefined ? (
              <p role="status" className="mt-2 text-sm text-slate-500">
                {en.meals.loadingIngredients}
              </p>
            ) : (
              <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-slate-200">
                {visibleIngredients.length > 0 ? (
                  <ul aria-label={en.meals.availableIngredients} className="p-1">
                    {visibleIngredients.map((item) => (
                      <li key={item.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 text-sm text-slate-700 hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={ingredientIds.includes(item.id)}
                            onChange={() => toggleIngredient(item)}
                            className="size-4 accent-[#426d4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                          />
                          {item.name}
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="px-3 py-3 text-sm text-slate-500">
                    {en.meals.noMatchingIngredients}
                  </p>
                )}
              </div>
            )}

            {trimmedIngredientSearch && !exactIngredient && (
              <button
                type="button"
                disabled={addingIngredient || pantryItems === undefined}
                onClick={() => void addIngredient()}
                className="mt-2 min-h-11 rounded-lg px-3 text-sm font-medium text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
              >
                {addingIngredient
                  ? en.meals.addingIngredient
                  : en.meals.addIngredient(trimmedIngredientSearch)}
              </button>
            )}
            {ingredientError && (
              <p role="alert" className="mt-2 text-sm font-medium text-red-700">
                {ingredientError}
              </p>
            )}
          </fieldset>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="hidden justify-end gap-2 border-t border-slate-100 pt-4 min-[900px]:flex">
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="min-h-11 rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
            >
              {en.meals.cancel}
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                addingIngredient ||
                !trimmedName ||
                Boolean(duplicate)
              }
              className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {en.meals.save}
            </button>
          </div>
          {meal && onDelete && (
            <button
              type="button"
              disabled={saving}
              onClick={onDelete}
              className="min-h-12 w-full rounded-lg bg-red-50 text-[16px] font-semibold text-red-700 min-[900px]:hidden"
            >
              {en.meals.deleteMeal}
            </button>
          )}
        </form>
      </section>
    </div>,
    document.body,
  )
}
