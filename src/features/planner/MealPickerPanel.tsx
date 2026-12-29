import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { QueryNotice } from '../../components/QueryNotice'
import { useRepositories } from '../../data/DataProvider'
import { useMeals, usePantryItems } from '../../data/hooks'
import type { Meal, MealSlot, PlanType } from '../../types/models'
import { getMealAvailability } from '../../lib/availability'
import { createId } from '../../lib/id'
import { en } from '../../i18n/en'
import { mealSlots } from './mealSlots'
import { scrollFocusedFieldIntoView } from '../../lib/scrollFocusedField'

type MealFilter = 'all' | 'favorites' | 'recent' | MealSlot

export function MealPickerPanel({
  plan,
  slot,
  selectedDishes,
  onClose,
  onToggle,
}: {
  plan: PlanType
  slot: MealSlot
  selectedDishes: Array<{ title: string; mealId?: string }>
  onClose: () => void
  onToggle: (meal: Meal, created: boolean) => void
}) {
  const { meals: mealRepository } = useRepositories()
  const mealsQuery = useMeals()
  const pantryQuery = usePantryItems()
  const meals = mealsQuery.data
  const pantryItems = pantryQuery.data
  const [filter, setFilter] = useState<MealFilter>('all')
  const [search, setSearch] = useState('')
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newNotes, setNewNotes] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string>()

  const slotLabel =
    mealSlots.find((mealSlot) => mealSlot.slot === slot)?.label ?? slot
  const planLabel =
    plan === 'adults' ? en.planner.adults : en.planner.daughter
  const filterChips: Array<{ value: MealFilter; label: string }> = [
    { value: 'all', label: en.meals.pickerAll },
    { value: 'favorites', label: en.meals.favoritesFilter },
    { value: 'recent', label: en.meals.pickerRecent },
    ...mealSlots.map(({ slot, label }) => ({ value: slot, label })),
  ]

  const visibleMeals = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (meals ?? [])
      .filter((meal) => {
        const matchesPlan = meal.suitableFor.includes(plan)
        const matchesSearch =
          !query ||
          meal.name.toLowerCase().includes(query) ||
          (meal.notes?.toLowerCase().includes(query) ?? false)
        const matchesFilter =
          filter === 'all'
            ? true
            : filter === 'favorites'
              ? meal.favorite
              : filter === 'recent'
                ? Boolean(meal.lastUsedAt)
                : !meal.category ||
                  meal.category === 'any' ||
                  meal.category === filter
        return matchesPlan && matchesSearch && matchesFilter
      })
      .sort(
        (first, second) =>
          Number(second.favorite) - Number(first.favorite) ||
          (second.lastUsedAt ?? '').localeCompare(first.lastUsedAt ?? '') ||
          first.name.localeCompare(second.name),
      )
  }, [filter, meals, plan, search])

  const duplicate = (meals ?? []).find(
    (meal) => meal.name.toLowerCase() === newName.trim().toLowerCase(),
  )

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }

  async function toggleFavorite(meal: Meal) {
    setError(undefined)
    try {
      await mealRepository.upsert({
        ...meal,
        favorite: !meal.favorite,
        updatedAt: new Date().toISOString(),
      })
    } catch {
      setError(en.meals.saveError)
    }
  }

  async function createMeal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newName.trim()
    if (creating || meals === undefined || !name || duplicate) {
      return
    }

    setCreating(true)
    setError(undefined)
    const timestamp = new Date().toISOString()
    const meal: Meal = {
      id: createId(),
      name,
      notes: newNotes.trim() || undefined,
      category: slot,
      suitableFor: [plan],
      favorite: false,
      ingredientIds: [],
      useCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
      deleted: false,
    }
    try {
      const upsertedMeal = await mealRepository.upsert(meal)
      const savedMeal =
        upsertedMeal ?? (await mealRepository.findByName(name))
      if (!savedMeal) {
        throw new Error('The new meal could not be loaded after saving.')
      }
      onToggle(savedMeal, savedMeal.id === meal.id)
      setQuickAddOpen(false)
      setNewName('')
      setNewNotes('')
      setCreating(false)
    } catch {
      setError(en.meals.saveError)
      setCreating(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex justify-end bg-slate-950/35"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
      onKeyDown={handleKeyDown}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="meal-picker-title"
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col bg-white shadow-xl min-[900px]:h-full min-[900px]:max-h-none min-[900px]:max-w-md meal-picker-panel-enter"
        onFocusCapture={(event) =>
          scrollFocusedFieldIntoView(event.target)
        }
      >
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-4 min-[900px]:pt-4">
          <div>
            <h2
              id="meal-picker-title"
              className="text-lg font-semibold text-slate-900"
            >
              {en.meals.pickerTitle(planLabel)}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {slotLabel} · {planLabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              {en.meals.pickerDone}
            </button>
            <button
              type="button"
              aria-label={en.meals.closePicker}
              onClick={onClose}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              <span aria-hidden="true" className="text-xl">
                ×
              </span>
            </button>
          </div>
        </header>

        <div className="space-y-3 border-b border-slate-200 px-5 py-4">
          <label>
            <span className="sr-only">{en.meals.searchLabel}</span>
            <input
              type="search"
              enterKeyHint="search"
              autoFocus
              value={search}
              placeholder={en.meals.searchPlaceholder}
              onChange={(event) => setSearch(event.currentTarget.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
          </label>
          <div
            role="group"
            aria-label={en.meals.categoryFilter}
            className="flex flex-wrap gap-2"
          >
            {filterChips.map((chip) => (
              <button
                key={chip.value}
                type="button"
                aria-pressed={filter === chip.value}
                onClick={() => setFilter(chip.value)}
                className={[
                  'min-h-11 rounded-full border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
                  filter === chip.value
                    ? 'border-[#b9cbb8] bg-[#eef4ed] text-[#355d3d]'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                ].join(' ')}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mt-3 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        {meals !== undefined && (
          <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
        )}
        <QueryNotice error={pantryQuery.error} onRetry={pantryQuery.refetch} />

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {meals === undefined ? (
            mealsQuery.error ? (
              <QueryNotice
                error={mealsQuery.error}
                onRetry={mealsQuery.refetch}
              />
            ) : (
              <p role="status" className="py-6 text-center text-sm text-slate-500">
                {en.meals.loading}
              </p>
            )
          ) : visibleMeals.length === 0 ? (
            <p role="status" className="py-8 text-center text-sm text-slate-500">
              {en.meals.pickerEmpty}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {visibleMeals.map((meal) => {
                const isSelected = selectedDishes.some(
                  (dish) =>
                    dish.mealId === meal.id ||
                    dish.title.trim().toLowerCase() ===
                      meal.name.trim().toLowerCase(),
                )
                const availability =
                  pantryItems === undefined
                    ? undefined
                    : getMealAvailability(meal, pantryItems)
                const availabilityNames = [
                  availability?.outItems.length
                    ? en.meals.ingredientsOut(
                        availability.outItems.map((item) => item.name).join(', '),
                      )
                    : '',
                  availability?.lowItems.length
                    ? en.meals.ingredientsLow(
                        availability.lowItems.map((item) => item.name).join(', '),
                      )
                    : '',
                ].filter(Boolean)
                const availabilityLabel =
                  availability?.status === 'ok'
                    ? en.meals.ingredientsInStock
                    : availabilityNames.join(' · ')
                const dotClass =
                  availability?.status === 'ok'
                    ? 'bg-emerald-600'
                    : availability?.status === 'warn'
                      ? 'bg-amber-500'
                      : availability?.status === 'bad'
                        ? 'bg-red-600'
                        : ''

                return (
                  <li
                    key={meal.id}
                    className="flex items-start gap-2 py-3 first:pt-1 last:pb-1"
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onToggle(meal, false)}
                      className="min-h-11 min-w-0 flex-1 rounded-lg py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="block min-w-0 break-words font-semibold text-slate-900">
                          {meal.name}
                        </span>
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="shrink-0 font-semibold text-[#355d3d]"
                          >
                            ✓
                          </span>
                        )}
                      </span>
                      {meal.notes && (
                        <span className="mt-0.5 line-clamp-2 block text-sm text-slate-500">
                          {meal.notes}
                        </span>
                      )}
                      {availability &&
                        availability.status !== 'none' &&
                        availabilityLabel && (
                          <span className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
                            <span
                              aria-hidden="true"
                              className={`size-2 shrink-0 rounded-full ${dotClass}`}
                            />
                            {availabilityLabel}
                          </span>
                        )}
                    </button>
                    <button
                      type="button"
                      aria-label={
                        meal.favorite ? en.meals.unfavorite : en.meals.favorite
                      }
                      aria-pressed={meal.favorite}
                      onClick={() => void toggleFavorite(meal)}
                      className="grid size-11 shrink-0 place-items-center rounded-lg text-xl text-amber-600 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                    >
                      {meal.favorite ? '★' : '☆'}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <footer className="border-t border-slate-200 bg-white px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {quickAddOpen ? (
            <form className="space-y-3" onSubmit={(event) => void createMeal(event)}>
              <label className="block">
                <span className="sr-only">{en.meals.name}</span>
                <input
                  type="text"
                  enterKeyHint="done"
                  autoFocus
                  required
                  value={newName}
                  placeholder={en.meals.pickerNamePlaceholder}
                  onChange={(event) => setNewName(event.currentTarget.value)}
                  className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                />
              </label>
              <label className="block">
                <span className="sr-only">{en.meals.notes}</span>
                <textarea
                  rows={2}
                  value={newNotes}
                  placeholder={en.meals.pickerNotesPlaceholder}
                  onChange={(event) => setNewNotes(event.currentTarget.value)}
                  className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                />
              </label>
              {duplicate && (
                <p role="alert" className="text-sm text-amber-800">
                  {en.meals.pickerDuplicate(duplicate.name)}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => {
                    setQuickAddOpen(false)
                    setNewName('')
                    setNewNotes('')
                  }}
                  className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                >
                  {en.meals.cancel}
                </button>
                <button
                  type="submit"
                  disabled={
                    creating ||
                    meals === undefined ||
                    !newName.trim() ||
                    Boolean(duplicate)
                  }
                  className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {en.meals.pickerCreateMeal}
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="min-h-11 w-full rounded-lg border border-[#cbdac9] px-4 text-sm font-semibold text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              {en.meals.pickerNewMeal}
            </button>
          )}
        </footer>
      </aside>
    </div>,
    document.body,
  )
}
