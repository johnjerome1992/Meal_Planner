import { useCallback, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { PageHeader } from '../../components/PageHeader'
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

function RadioOptionSheet({
  open,
  title,
  options,
  value,
  onChoose,
  onClose,
}: {
  open: boolean
  title: string
  options: Array<{ value: string; label: string }>
  value: string
  onChoose: (value: string) => void
  onClose: () => void
}) {
  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end bg-slate-950/35"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bottom-sheet-enter flex max-h-[70dvh] w-full flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <header className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-slate-200 px-3 pt-[env(safe-area-inset-top)] pb-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-medium text-slate-700"
          >
            {en.meals.cancel}
          </button>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 justify-self-end rounded-lg px-3 text-sm font-semibold text-[#355d3d]"
          >
            Done
          </button>
        </header>
        <div
          role="radiogroup"
          aria-label={title}
          className="overflow-y-auto px-3 py-2"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={value === option.value}
              onClick={() => onChoose(option.value)}
              className={[
                'flex min-h-12 w-full items-center justify-between rounded-lg px-3 text-left text-[16px]',
                value === option.value
                  ? 'bg-[#eef4ed] font-semibold text-[#355d3d]'
                  : 'text-slate-800',
              ].join(' ')}
            >
              <span>{option.label}</span>
              {value === option.value && (
                <span aria-hidden="true">✓</span>
              )}
            </button>
          ))}
        </div>
      </section>
    </div>,
    document.body,
  )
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
  const [filterSheet, setFilterSheet] = useState<
    'slot' | 'plan' | 'sort' | null
  >(null)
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
      <PageHeader
        id="meals-title"
        title={en.navigation.meals}
        actions={
        <button
          type="button"
          aria-label={en.meals.addMeal}
          disabled={meals === undefined}
          onClick={openNewMealForm}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-2xl font-medium text-[#355d3d] hover:bg-[#eef4ed] disabled:opacity-50 min-[900px]:min-h-11 min-[900px]:size-auto min-[900px]:rounded-lg min-[900px]:bg-[#426d4c] min-[900px]:px-4 min-[900px]:text-sm min-[900px]:font-semibold min-[900px]:text-white min-[900px]:hover:bg-[#355d3d]"
        >
          <span aria-hidden="true" className="min-[900px]:hidden">+</span>
          <span className="hidden min-[900px]:inline">+ {en.meals.addMeal}</span>
        </button>
        }
      />

      {error && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {meals !== undefined && (
        <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
      )}
      <QueryNotice error={pantryQuery.error} onRetry={pantryQuery.refetch} />

      <div className="min-[900px]:hidden">
        <div className="sticky top-[calc(var(--phone-top-bar-height)+env(safe-area-inset-top))] z-[9] -mx-3 border-b border-slate-200 bg-[#f5f7f5]/95 px-3 py-2 backdrop-blur">
          <label>
            <span className="sr-only">{en.meals.searchLabel}</span>
            <input
              type="search"
              enterKeyHint="search"
              value={search}
              placeholder={en.meals.searchPlaceholder}
              onChange={(event) => setSearch(event.currentTarget.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-[16px] text-slate-900"
            />
          </label>
          <div className="-mx-3 mt-2 flex min-h-9 overflow-x-auto px-3 pb-0.5">
            <button
              type="button"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((current) => !current)}
              className={[
                'mr-2 h-9 shrink-0 rounded-full border px-3 text-[13px] font-medium',
                favoritesOnly
                  ? 'border-[#b9cbb8] bg-[#eef4ed] text-[#355d3d]'
                  : 'border-slate-200 bg-white text-slate-600',
              ].join(' ')}
            >
              ★ Favorites{favoritesOnly ? ' •' : ''}
            </button>
            <button
              type="button"
              aria-expanded={filterSheet === 'slot'}
              onClick={() => setFilterSheet('slot')}
              className={[
                'mr-2 h-9 shrink-0 rounded-full border px-3 text-[13px] font-medium',
                categoryFilter !== 'all'
                  ? 'border-[#b9cbb8] bg-[#eef4ed] text-[#355d3d]'
                  : 'border-slate-200 bg-white text-slate-600',
              ].join(' ')}
            >
              {categoryFilter === 'all'
                ? 'Slot ▾'
                : `Slot: ${getCategoryLabel(categoryFilter)} ▾`}
              {categoryFilter !== 'all' ? ' •' : ''}
            </button>
            <button
              type="button"
              aria-expanded={filterSheet === 'plan'}
              onClick={() => setFilterSheet('plan')}
              className={[
                'mr-2 h-9 shrink-0 rounded-full border px-3 text-[13px] font-medium',
                planFilter !== 'all'
                  ? 'border-[#b9cbb8] bg-[#eef4ed] text-[#355d3d]'
                  : 'border-slate-200 bg-white text-slate-600',
              ].join(' ')}
            >
              {planFilter === 'all'
                ? 'Plan ▾'
                : `Plan: ${planFilter === 'adults' ? en.meals.adults : en.meals.daughter} ▾`}
              {planFilter !== 'all' ? ' •' : ''}
            </button>
            <button
              type="button"
              aria-expanded={filterSheet === 'sort'}
              onClick={() => setFilterSheet('sort')}
              className="h-9 shrink-0 rounded-full border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-600"
            >
              {sort === 'alphabetical'
                ? 'A–Z ▾'
                : sort === 'recent'
                  ? 'Recently used ▾'
                  : 'Most used ▾'}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-6 hidden gap-3 rounded-xl border border-slate-200 bg-white p-4 min-[900px]:grid sm:grid-cols-2 lg:grid-cols-4">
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

      <div className="min-[900px]:hidden">
        {meals === undefined ? (
          mealsQuery.error ? (
            <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
          ) : (
            <p role="status" className="mt-5 text-[13px] text-slate-500">
              {en.meals.loading}
            </p>
          )
        ) : meals.length === 0 ? (
          <div className="mt-5 text-center text-[13px] text-slate-600">
            <p>{en.meals.emptyTitle}</p>
            <button
              type="button"
              onClick={openNewMealForm}
              className="mt-2 min-h-11 rounded-lg px-3 font-semibold text-[#355d3d]"
            >
              {en.meals.emptyAction}
            </button>
          </div>
        ) : visibleMeals.length === 0 ? (
          <p role="status" className="mt-5 text-center text-[13px] text-slate-600">
            {en.meals.noResults}
          </p>
        ) : (
          <ul className="mt-2 border-t border-slate-100">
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
              const slotLabel = getCategoryLabel(meal.category)
              const planLabel = meal.suitableFor
                .map((plan) =>
                  plan === 'adults' ? en.meals.adults : en.meals.daughter,
                )
                .join(', ')

              return (
                <li
                  key={meal.id}
                  className="grid min-h-[52px] grid-cols-[minmax(0,1fr)_44px] items-center border-b border-slate-100"
                >
                  <button
                    type="button"
                    onClick={() => openEditMealForm(meal)}
                    className="flex min-h-[52px] min-w-0 items-center pr-2 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[16px] font-medium text-slate-900">
                          {meal.name}
                        </span>
                        {availability &&
                          availability.status !== 'none' &&
                          availabilityLabel &&
                          availabilityDotClass && (
                            <span
                              role="img"
                              aria-label={availabilityLabel}
                              title={availabilityLabel}
                              className="size-2 shrink-0 rounded-full"
                            >
                              <span
                                aria-hidden="true"
                                className={`block size-2 rounded-full ${availabilityDotClass}`}
                              />
                            </span>
                          )}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] leading-4 text-slate-500">
                        {slotLabel} · {planLabel} · {en.meals.useCount(meal.useCount)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={
                      meal.favorite ? en.meals.unfavorite : en.meals.favorite
                    }
                    aria-pressed={meal.favorite}
                    onClick={() => void toggleFavorite(meal)}
                    className="grid size-11 place-items-center justify-self-end rounded-lg text-xl text-amber-600"
                  >
                    {meal.favorite ? '★' : '☆'}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="hidden min-[900px]:block">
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
      </div>

      <RadioOptionSheet
        open={filterSheet === 'slot'}
        title={en.meals.categoryFilter}
        options={[
          { value: 'all', label: en.meals.allCategories },
          ...mealSlots.map(({ slot, label }) => ({ value: slot, label })),
        ]}
        value={categoryFilter}
        onChoose={(value) => {
          if (isCategoryFilter(value)) setCategoryFilter(value)
          setFilterSheet(null)
        }}
        onClose={() => setFilterSheet(null)}
      />
      <RadioOptionSheet
        open={filterSheet === 'plan'}
        title={en.meals.planFilter}
        options={[
          { value: 'all', label: en.meals.allPlans },
          { value: 'adults', label: en.meals.adults },
          { value: 'daughter', label: en.meals.daughter },
        ]}
        value={planFilter}
        onChoose={(value) => {
          if (isPlanFilter(value)) setPlanFilter(value)
          setFilterSheet(null)
        }}
        onClose={() => setFilterSheet(null)}
      />
      <RadioOptionSheet
        open={filterSheet === 'sort'}
        title={en.meals.sortLabel}
        options={[
          { value: 'alphabetical', label: en.meals.sortAlphabetical },
          { value: 'recent', label: en.meals.sortRecent },
          { value: 'mostUsed', label: en.meals.sortMostUsed },
        ]}
        value={sort}
        onChoose={(value) => {
          if (isMealSort(value)) setSort(value)
          setFilterSheet(null)
        }}
        onClose={() => setFilterSheet(null)}
      />

      {formOpen && (
        <MealForm
          key={editingMeal?.id ?? 'new'}
          meal={editingMeal}
          existingMeals={meals ?? []}
          onCancel={() => setFormOpen(false)}
          onSave={saveMeal}
          onDelete={
            editingMeal
              ? () => {
                  setFormOpen(false)
                  setEditingMeal(undefined)
                  setDeleteCandidate(editingMeal)
                }
              : undefined
          }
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
