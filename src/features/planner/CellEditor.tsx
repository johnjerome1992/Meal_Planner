import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useRepositories } from '../../data/DataProvider'
import { useMeals, usePantryItems } from '../../data/hooks'
import { findOrCreateMeal } from '../../data/mealLibrary'
import type { Meal, MealSlot, PlanEntry, PlanType } from '../../types/models'
import { getMealAvailability } from '../../lib/availability'
import { en } from '../../i18n/en'
import { MealPickerPanel } from './MealPickerPanel'

type PopoverAnchor = {
  bottom: number
  left: number
}

export function CellEditor({
  date,
  weekStart,
  plan,
  slot,
  entry,
  anchor,
  presentation = 'popover',
  onCancel,
  onSaved,
  onCleared,
  onMealAdded,
}: {
  date: string
  weekStart: string
  plan: PlanType
  slot: MealSlot
  entry?: PlanEntry
  anchor?: PopoverAnchor
  presentation?: 'popover' | 'bottomSheet'
  onCancel: () => void
  onSaved: (addedMealName?: string) => void
  onCleared: (entry: PlanEntry) => void
  onMealAdded: (name: string) => void
}) {
  const { meals, plans, pantry } = useRepositories()
  const mealLibrary = useMeals() ?? []
  const pantryItems = usePantryItems()
  const [title, setTitle] = useState(entry?.title ?? '')
  const [details, setDetails] = useState(entry?.details ?? '')
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [copyMessage, setCopyMessage] = useState<string>()
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1)
  const [browseOpen, setBrowseOpen] = useState(false)
  const [addingMissing, setAddingMissing] = useState(false)
  const [availabilityError, setAvailabilityError] = useState<string>()
  const [availabilityMessage, setAvailabilityMessage] = useState<string>()
  const mealNameInputRef = useRef<HTMLInputElement | null>(null)
  const browseButtonRef = useRef<HTMLButtonElement | null>(null)
  const suggestions = useMemo(() => {
    const query = title.trim().toLowerCase()
    return mealLibrary
      .filter((meal) => !query || meal.name.toLowerCase().includes(query))
      .sort(
        (first, second) =>
          Number(second.favorite) - Number(first.favorite) ||
          (second.lastUsedAt ?? '').localeCompare(first.lastUsedAt ?? '') ||
          first.name.localeCompare(second.name),
      )
      .slice(0, 8)
  }, [mealLibrary, title])
  const selectedMeal = useMemo(() => {
    const normalizedTitle = title.trim().toLowerCase()
    if (!normalizedTitle) {
      return undefined
    }

    return (
      mealLibrary.find(
        (meal) => meal.name.toLowerCase() === normalizedTitle,
      ) ??
      (entry?.title.trim().toLowerCase() === normalizedTitle
        ? mealLibrary.find((meal) => meal.id === entry.mealId)
        : undefined)
    )
  }, [entry, mealLibrary, title])
  const availability =
    selectedMeal && pantryItems
      ? getMealAvailability(selectedMeal, pantryItems)
      : undefined
  const missingItems = availability
    ? [...availability.outItems, ...availability.lowItems]
    : []
  const availabilityHint =
    availability?.status === 'ok'
      ? en.meals.ingredientsInStock
      : [
          availability?.outItems.length
            ? en.meals.availabilityOut(
                availability.outItems.length,
                availability.outItems.map((item) => item.name).join(', '),
              )
            : '',
          availability?.lowItems.length
            ? en.meals.availabilityLow(
                availability.lowItems.length,
                availability.lowItems.map((item) => item.name).join(', '),
              )
            : '',
        ]
          .filter(Boolean)
          .join(' · ')
  const availabilityDotClass =
    availability?.status === 'ok'
      ? 'bg-emerald-600'
      : availability?.status === 'warn'
        ? 'bg-amber-500'
        : availability?.status === 'bad'
          ? 'bg-red-600'
          : ''

  const isBottomSheet = presentation === 'bottomSheet'
  const top =
    !isBottomSheet && anchor
      ? Math.max(8, Math.min(anchor.bottom + 8, window.innerHeight - 360))
      : undefined
  const left =
    !isBottomSheet && anchor
      ? Math.max(8, Math.min(anchor.left, window.innerWidth - 376))
      : undefined

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  function handleFieldKeyDown(
    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void save()
    }
  }

  function chooseSuggestion(meal: Meal) {
    updateTitle(meal.name)
    setActiveSuggestionIndex(-1)
    setSuggestionsOpen(false)
  }

  function updateTitle(value: string) {
    setTitle(value)
    setAvailabilityError(undefined)
    setAvailabilityMessage(undefined)
    setCopyMessage(undefined)
  }

  function closeMealPicker() {
    setBrowseOpen(false)
    window.requestAnimationFrame(() => browseButtonRef.current?.focus())
  }

  function chooseMealFromPicker(meal: Meal, created: boolean) {
    updateTitle(meal.name)
    setDetails(meal.notes ?? '')
    setActiveSuggestionIndex(-1)
    setSuggestionsOpen(false)
    setBrowseOpen(false)
    if (created) {
      onMealAdded(meal.name)
    }
    window.requestAnimationFrame(() => mealNameInputRef.current?.focus())
  }

  function handleMealNameKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && suggestions.length > 0) {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveSuggestionIndex((index) =>
        index >= suggestions.length - 1 ? 0 : index + 1,
      )
      return
    }
    if (event.key === 'ArrowUp' && suggestions.length > 0) {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveSuggestionIndex((index) =>
        index <= 0 ? suggestions.length - 1 : index - 1,
      )
      return
    }
    if (
      event.key === 'Enter' &&
      suggestionsOpen &&
      activeSuggestionIndex >= 0
    ) {
      const suggestion = suggestions[activeSuggestionIndex]
      if (suggestion) {
        event.preventDefault()
        chooseSuggestion(suggestion)
        return
      }
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      void save()
    }
  }

  async function addMissingToToBuy() {
    if (addingMissing || missingItems.length === 0) {
      return
    }

    setAddingMissing(true)
    setAvailabilityError(undefined)
    setAvailabilityMessage(undefined)
    let addedCount = 0
    try {
      for (const item of missingItems) {
        if (item.needsToBuy) {
          continue
        }
        await pantry.upsert({ ...item, needsToBuy: true })
        addedCount += 1
      }
      setAvailabilityMessage(
        addedCount > 0
          ? en.editor.missingAdded(addedCount)
          : en.editor.missingAlreadyOnList,
      )
    } catch {
      setAvailabilityError(en.editor.missingAddError)
    } finally {
      setAddingMissing(false)
    }
  }

  async function copyToOtherPlan() {
    if (!entry || saving || !title.trim()) {
      return
    }

    const destinationPlan: PlanType =
      plan === 'adults' ? 'daughter' : 'adults'
    const destinationLabel =
      destinationPlan === 'adults' ? en.planner.adults : en.planner.daughter
    setSaving(true)
    setError(undefined)
    setCopyMessage(undefined)
    try {
      const destinationEntries = await plans.getWeek(
        weekStart,
        destinationPlan,
      )
      const occupant = destinationEntries.find(
        (candidate) =>
          candidate.date === entry.date && candidate.slot === entry.slot,
      )
      if (
        occupant &&
        !window.confirm(en.editor.copyToPlanConfirm(destinationLabel))
      ) {
        return
      }

      const copiedTitle = title.trim()
      const linkedMeal = mealLibrary.find(
        (meal) => meal.name.toLowerCase() === copiedTitle.toLowerCase(),
      )
      const updatedAt = new Date().toISOString()
      await plans.upsertEntry({
        id: globalThis.crypto.randomUUID(),
        weekStart,
        date: entry.date,
        plan: destinationPlan,
        slot: entry.slot,
        mealId:
          linkedMeal?.id ??
          (copiedTitle.toLowerCase() === entry.title.toLowerCase()
            ? entry.mealId
            : undefined),
        title: copiedTitle,
        details: details.trim() || undefined,
        createdAt: updatedAt,
        updatedAt,
        deleted: false,
      })
      setCopyMessage(en.editor.copyToPlanSuccess(destinationLabel))
    } catch {
      setError(en.editor.copyToPlanError)
    } finally {
      setSaving(false)
    }
  }

  async function save() {
    if (saving) {
      return
    }

    const mealName = title.trim()
    if (!mealName) {
      setError(en.editor.mealNameRequired)
      return
    }

    setSaving(true)
    setError(undefined)
    try {
      const { meal, created } = await findOrCreateMeal(
        meals,
        mealName,
        plan,
        slot,
      )
      const timestamp = new Date().toISOString()
      await plans.upsertEntry({
        id: entry?.id ?? globalThis.crypto.randomUUID(),
        weekStart,
        date,
        plan,
        slot,
        mealId: meal.id,
        title: mealName,
        details: details.trim() || undefined,
        createdAt: entry?.createdAt ?? timestamp,
        updatedAt: timestamp,
        deleted: false,
      })
      onSaved(created ? meal.name : undefined)
    } catch {
      setError(en.editor.saveError)
      setSaving(false)
    }
  }

  async function clear() {
    if (!entry || saving) {
      return
    }

    setSaving(true)
    setError(undefined)
    try {
      await plans.removeEntry(entry.id)
      onCleared(entry)
    } catch {
      setError(en.editor.clearError)
      setSaving(false)
    }
  }

  const editor = (
    <div
      role="dialog"
      aria-modal={isBottomSheet || undefined}
      aria-hidden={browseOpen || undefined}
      aria-labelledby="cell-editor-title"
      className={
        isBottomSheet
          ? 'bottom-sheet-enter max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl bg-white px-5 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl'
          : 'fixed z-50 max-h-[calc(100dvh-1rem)] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl'
      }
      style={
        isBottomSheet
          ? undefined
          : {
              top,
              left,
              maxHeight:
                top === undefined
                  ? undefined
                  : `calc(100dvh - ${top + 8}px)`,
            }
      }
    >
      <h2 id="cell-editor-title" className="text-lg font-semibold text-slate-900">
        {entry ? en.editor.editTitle : en.editor.addTitle}
      </h2>
      <form
        className="mt-4 space-y-4"
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
      >
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="cell-meal-name"
              className="block text-sm font-medium text-slate-700"
            >
              {en.editor.mealName}
            </label>
            <button
              ref={browseButtonRef}
              type="button"
              onClick={() => {
                setSuggestionsOpen(false)
                setBrowseOpen(true)
              }}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              {en.meals.browseMeals}
            </button>
          </div>
          <div className="relative">
            <input
              ref={mealNameInputRef}
              id="cell-meal-name"
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={suggestionsOpen && suggestions.length > 0}
              aria-controls={
                suggestionsOpen && suggestions.length > 0
                  ? 'cell-meal-suggestions'
                  : undefined
              }
              aria-activedescendant={
                suggestionsOpen &&
                activeSuggestionIndex >= 0 &&
                suggestions[activeSuggestionIndex]
                  ? `cell-meal-suggestion-${activeSuggestionIndex}`
                  : undefined
              }
              autoComplete="off"
              autoFocus
              value={title}
              onFocus={() => setSuggestionsOpen(true)}
              onBlur={() => setSuggestionsOpen(false)}
              onChange={(event) => {
                updateTitle(event.currentTarget.value)
                setActiveSuggestionIndex(-1)
                setSuggestionsOpen(true)
              }}
              onKeyDown={handleMealNameKeyDown}
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
            {suggestionsOpen && suggestions.length > 0 && (
              <ul
                id="cell-meal-suggestions"
                role="listbox"
                aria-label={en.meals.searchLabel}
                className="absolute inset-x-0 top-full z-10 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
              >
                {suggestions.map((meal, index) => (
                  <li
                    key={meal.id}
                    id={`cell-meal-suggestion-${index}`}
                    role="option"
                    aria-selected={activeSuggestionIndex === index}
                    onPointerDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveSuggestionIndex(index)}
                    onClick={() => chooseSuggestion(meal)}
                    className={[
                      'cursor-pointer px-3 py-2 text-sm text-slate-800',
                      activeSuggestionIndex === index
                        ? 'bg-[#eef4ed]'
                        : 'hover:bg-slate-50',
                    ].join(' ')}
                  >
                    <span className="block font-medium">{meal.name}</span>
                    {(meal.favorite || meal.lastUsedAt) && (
                      <span className="mt-0.5 block text-xs text-slate-500">
                        {[
                          meal.favorite ? en.meals.favoritesFilter : '',
                          meal.lastUsedAt ? en.meals.sortRecent : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="cell-meal-details"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            {en.editor.details}
          </label>
          <textarea
            id="cell-meal-details"
            rows={3}
            value={details}
            onChange={(event) => setDetails(event.currentTarget.value)}
            onKeyDown={handleFieldKeyDown}
            className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
        </div>

        {availability && availability.status !== 'none' && availabilityHint && (
          <div className="rounded-lg bg-[#f5f7f5] p-3">
            <p className="flex items-center gap-2 text-sm text-slate-700">
              <span
                aria-hidden="true"
                className={`size-2.5 shrink-0 rounded-full ${availabilityDotClass}`}
              />
              {availabilityHint}
            </p>
            {missingItems.length > 0 && (
              <button
                type="button"
                disabled={addingMissing}
                onClick={() => void addMissingToToBuy()}
                className="mt-2 min-h-11 rounded-lg px-3 text-sm font-semibold text-[#355d3d] hover:bg-[#eaf1e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
              >
                {addingMissing
                  ? en.editor.addingMissingToToBuy
                  : en.editor.addMissingToToBuy}
              </button>
            )}
            {availabilityError && (
              <p role="alert" className="mt-2 text-sm font-medium text-red-700">
                {availabilityError}
              </p>
            )}
            {availabilityMessage && (
              <p role="status" className="mt-2 text-sm text-[#355d3d]">
                {availabilityMessage}
              </p>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {entry && (
            <button
              type="button"
              disabled={saving || !title.trim()}
              onClick={() => void copyToOtherPlan()}
              className="hidden min-h-11 rounded-lg px-3 text-sm font-medium text-[#594873] hover:bg-[#f1edf6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-50 min-[900px]:inline-flex min-[900px]:items-center"
            >
              {en.editor.copyToPlan(
                plan === 'adults' ? en.planner.daughter : en.planner.adults,
              )}
            </button>
          )}
          <button
            type="button"
            disabled={!entry || saving}
            onClick={() => void clear()}
            className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {en.editor.clear}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
          >
            {en.editor.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
          >
            {en.editor.save}
          </button>
        </div>
        {copyMessage && (
          <p role="status" className="text-sm text-[#355d3d]">
            {copyMessage}
          </p>
        )}
      </form>
    </div>
  )

  return createPortal(
    <>
      {isBottomSheet ? (
        <div
          className="fixed inset-0 z-[60] flex items-end bg-slate-950/35 min-[900px]:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              onCancel()
            }
          }}
        >
          {editor}
        </div>
      ) : (
        editor
      )}
      {browseOpen && (
        <MealPickerPanel
          plan={plan}
          slot={slot}
          onClose={closeMealPicker}
          onSelect={chooseMealFromPicker}
        />
      )}
    </>,
    document.body,
  )
}
