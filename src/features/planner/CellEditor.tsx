import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useRepositories } from '../../data/DataProvider'
import { useMeals } from '../../data/hooks'
import { findOrCreateMeal } from '../../data/mealLibrary'
import type { Meal, MealSlot, PlanEntry, PlanType } from '../../types/models'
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
  const { meals, plans } = useRepositories()
  const mealLibrary = useMeals() ?? []
  const [title, setTitle] = useState(entry?.title ?? '')
  const [details, setDetails] = useState(entry?.details ?? '')
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1)
  const [browseOpen, setBrowseOpen] = useState(false)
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
    setTitle(meal.name)
    setActiveSuggestionIndex(-1)
    setSuggestionsOpen(false)
  }

  function closeMealPicker() {
    setBrowseOpen(false)
    window.requestAnimationFrame(() => browseButtonRef.current?.focus())
  }

  function chooseMealFromPicker(meal: Meal, created: boolean) {
    setTitle(meal.name)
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
          : 'fixed z-50 w-[min(22rem,calc(100vw-1rem))] rounded-xl border border-slate-200 bg-white p-5 shadow-xl'
      }
      style={isBottomSheet ? undefined : { top, left }}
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
                setTitle(event.currentTarget.value)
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

        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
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
