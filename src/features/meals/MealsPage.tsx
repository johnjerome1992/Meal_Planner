import { useCallback, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { PageTitle } from '../../components/PageTitle'
import { QueryNotice } from '../../components/QueryNotice'
import { useRepositories } from '../../data/DataProvider'
import { useMeals, usePantryItems } from '../../data/hooks'
import type { Meal, MealSlot, PlanType } from '../../types/models'
import { en } from '../../i18n/en'
import { getMealAvailability } from '../../lib/availability'
import { mealSlots } from '../planner/mealSlots'
import { MealDeleteUndoToast } from './MealDeleteUndoToast'
import { MealForm } from './MealForm'

type MealSort = 'alphabetical' | 'recent' | 'mostUsed'

function isMealSort(value: string): value is MealSort {
  return value === 'alphabetical' || value === 'recent' || value === 'mostUsed'
}

function isCategoryFilter(value: string): value is MealSlot | 'all' {
  return value === 'all' || mealSlots.some((item) => item.slot === value)
}

function isPlanFilter(value: string): value is PlanType | 'all' {
  return value === 'all' || value === 'adults' || value === 'daughter'
}

function getCategoryLabel(category: Meal['category']): string {
  if (!category || category === 'any') {
    return en.meals.anyCategory
  }
  return mealSlots.find((item) => item.slot === category)?.label ?? category
}

export function MealsPage() {
  const repositories = useRepositories()
  const mealsQuery = useMeals()
  const pantryQuery = usePantryItems()
  const meals = mealsQuery.data
  const pantryItems = pantryQuery.data
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<MealSort>('alphabetical')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<MealSlot | 'all'>('all')
  const [planFilter, setPlanFilter] = useState<PlanType | 'all'>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editingMeal, setEditingMeal] = useState<Meal>()
  const [deleteCandidate, setDeleteCandidate] = useState<Meal>()
  const [undoMeal, setUndoMeal] = useState<Meal | null>(null)
  const [error, setError] = useState<string>()
  const dismissUndo = useCallback(() => setUndoMeal(null), [])

  const visibleMeals = useMemo(() => {
    const query = search.trim().toLowerCase()
    const result = (meals ?? []).filter((meal) => {
      const matchesSearch =
        !query ||
        meal.name.toLowerCase().includes(query) ||
        (meal.notes?.toLowerCase().includes(query) ?? false)
      const matchesFavorite = !favoritesOnly || meal.favorite
      const matchesCategory =
        categoryFilter === 'all' ||
        !meal.category ||
        meal.category === 'any' ||
        meal.category === categoryFilter
      const matchesPlan =
        planFilter === 'all' || meal.suitableFor.includes(planFilter)
      return (
        matchesSearch &&
        matchesFavorite &&
        matchesCategory &&
        matchesPlan
      )
    })

    return result.sort((first, second) => {
      if (sort === 'mostUsed') {
        return (
          second.useCount - first.useCount ||
          first.name.localeCompare(second.name)
        )
      }
      if (sort === 'recent') {
        return (
          (second.lastUsedAt ?? '').localeCompare(first.lastUsedAt ?? '') ||
          first.name.localeCompare(second.name)
        )
      }
      return first.name.localeCompare(second.name)
    })
  }, [categoryFilter, favoritesOnly, meals, planFilter, search, sort])

  function openNewMealForm() {
    setEditingMeal(undefined)
    setFormOpen(true)
  }

  function openEditMealForm(meal: Meal) {
    setEditingMeal(meal)
    setFormOpen(true)
  }

  async function saveMeal(meal: Meal) {
    await repositories.meals.upsert(meal)
    setFormOpen(false)
    setEditingMeal(undefined)
    setError(undefined)
  }

  async function toggleFavorite(meal: Meal) {
    setError(undefined)
    try {
      await repositories.meals.upsert({
        ...meal,
        favorite: !meal.favorite,
        updatedAt: new Date().toISOString(),
      })
    } catch {
      setError(en.meals.saveError)
    }
  }

  async function confirmDelete() {
    if (!deleteCandidate) {
      return
    }

    setError(undefined)
    try {
      await repositories.meals.remove(deleteCandidate.id)
      setUndoMeal(deleteCandidate)
      setDeleteCandidate(undefined)
    } catch {
      setError(en.meals.deleteError)
    }
  }

  return (
    <section aria-labelledby="meals-title" aria-busy={meals === undefined}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle id="meals-title" title={en.navigation.meals} />
        <button
          type="button"
          disabled={meals === undefined}
          onClick={openNewMealForm}
          className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
        >
          + {en.meals.addMeal}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {meals !== undefined && (
        <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
      )}
      <QueryNotice error={pantryQuery.error} onRetry={pantryQuery.refetch} />

      <div className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="sm:col-span-2 lg:col-span-1">
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.meals.searchLabel}
          </span>
          <input
            type="search"
            value={search}
            placeholder={en.meals.searchPlaceholder}
            onChange={(event) => setSearch(event.currentTarget.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.meals.sortLabel}
          </span>
          <select
            value={sort}
            onChange={(event) => {
              const value = event.currentTarget.value
              if (isMealSort(value)) {
                setSort(value)
              }
            }}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            <option value="alphabetical">{en.meals.sortAlphabetical}</option>
            <option value="recent">{en.meals.sortRecent}</option>
            <option value="mostUsed">{en.meals.sortMostUsed}</option>
          </select>
        </label>

        <label>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.meals.categoryFilter}
          </span>
          <select
            value={categoryFilter}
            onChange={(event) => {
              const value = event.currentTarget.value
              if (isCategoryFilter(value)) {
                setCategoryFilter(value)
              }
            }}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            <option value="all">{en.meals.allCategories}</option>
            {mealSlots.map(({ slot, label }) => (
              <option key={slot} value={slot}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
              {en.meals.planFilter}
            </span>
            <select
              value={planFilter}
              onChange={(event) => {
                const value = event.currentTarget.value
                if (isPlanFilter(value)) {
                  setPlanFilter(value)
                }
              }}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              <option value="all">{en.meals.allPlans}</option>
              <option value="adults">{en.meals.adults}</option>
              <option value="daughter">{en.meals.daughter}</option>
            </select>
          </label>
          <button
            type="button"
            aria-pressed={favoritesOnly}
            onClick={() => setFavoritesOnly((current) => !current)}
            className={[
              'min-h-11 shrink-0 rounded-lg border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
              favoritesOnly
                ? 'border-[#b9cbb8] bg-[#eef4ed] text-[#355d3d]'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50',
            ].join(' ')}
          >
            ★ {en.meals.favoritesFilter}
          </button>
        </div>
      </div>

      {meals === undefined ? (
        mealsQuery.error ? (
          <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
        ) : (
          <p role="status" className="mt-6 text-sm text-slate-500">
            {en.meals.loading}
          </p>
        )
      ) : meals.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center">
          <p className="text-slate-700">{en.meals.emptyTitle}</p>
          <button
            type="button"
            onClick={openNewMealForm}
            className="mt-3 min-h-11 rounded-lg px-4 text-sm font-semibold text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            {en.meals.emptyAction}
          </button>
        </div>
      ) : visibleMeals.length === 0 ? (
        <p role="status" className="mt-6 rounded-xl bg-white px-5 py-8 text-center text-sm text-slate-600">
          {en.meals.noResults}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {visibleMeals.map((meal) => {
            const availability =
              pantryItems === undefined
                ? undefined
                : getMealAvailability(meal, pantryItems)
            const availabilityLabel =
              availability?.status === 'ok'
                ? en.meals.ingredientsInStock
                : availability?.status === 'warn'
                  ? en.meals.availabilityWarn
                  : availability?.status === 'bad'
                    ? en.meals.availabilityBad
                    : undefined
            const availabilityDotClass =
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
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words font-semibold text-slate-900">
                      {meal.name}
                    </h2>
                    {availability &&
                      availability.status !== 'none' &&
                      availabilityLabel && (
                        <span
                          role="img"
                          aria-label={availabilityLabel}
                          title={availabilityLabel}
                          className="inline-flex size-5 items-center justify-center"
                        >
                          <span
                            aria-hidden="true"
                            className={`size-2.5 rounded-full ${availabilityDotClass}`}
                          />
                        </span>
                      )}
                    {meal.favorite && (
                      <span className="rounded-full bg-[#eef4ed] px-2 py-0.5 text-xs font-medium text-[#355d3d]">
                        ★ {en.meals.favoritesFilter}
                      </span>
                    )}
                  </div>
                  {meal.notes && (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                      {meal.notes}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    {getCategoryLabel(meal.category)} ·{' '}
                    {meal.suitableFor
                      .map((plan) =>
                        plan === 'adults'
                          ? en.meals.adults
                          : en.meals.daughter,
                      )
                      .join(', ')}{' '}
                    · {en.meals.useCount(meal.useCount)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={
                      meal.favorite ? en.meals.unfavorite : en.meals.favorite
                    }
                    aria-pressed={meal.favorite}
                    onClick={() => void toggleFavorite(meal)}
                    className="grid size-11 place-items-center rounded-lg text-lg text-amber-600 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                  >
                    {meal.favorite ? '★' : '☆'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditMealForm(meal)}
                    className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                  >
                    {en.meals.editMeal}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteCandidate(meal)}
                    className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                  >
                    {en.meals.deleteMeal}
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {formOpen && (
        <MealForm
          key={editingMeal?.id ?? 'new'}
          meal={editingMeal}
          existingMeals={meals ?? []}
          onCancel={() => setFormOpen(false)}
          onSave={saveMeal}
        />
      )}

      {deleteCandidate &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/35 p-0 sm:items-center sm:p-4"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setDeleteCandidate(undefined)
              }
            }}
          >
            <section
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-meal-title"
              aria-describedby="delete-meal-description"
              className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6"
            >
              <h2
                id="delete-meal-title"
                className="text-lg font-semibold text-slate-900"
              >
                {en.meals.deleteConfirmTitle}
              </h2>
              <p
                id="delete-meal-description"
                className="mt-2 text-sm leading-6 text-slate-600"
              >
                {en.meals.deleteConfirmMessage(deleteCandidate.name)}
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteCandidate(undefined)}
                  className="min-h-11 rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                >
                  {en.meals.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => void confirmDelete()}
                  className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                >
                  {en.meals.confirmDelete}
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}

      {undoMeal && (
        <MealDeleteUndoToast
          key={undoMeal.id}
          meal={undoMeal}
          onDismiss={dismissUndo}
        />
      )}
    </section>
  )
}
