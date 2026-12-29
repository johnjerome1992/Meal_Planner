import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { QueryNotice } from '../../components/QueryNotice'
import { useRepositories } from '../../data/DataProvider'
import { useMeals, usePantryItems } from '../../data/hooks'
import { findOrCreateMeal } from '../../data/mealLibrary'
import { copyCellToPlan } from '../../data/copyCell'
import { changeBus } from '../../data/supabase/changeBus'
import { parseDishInput } from '../../lib/parseDishInput'
import type {
  CellDishDraft,
  Meal,
  MealSlot,
  PlanEntry,
  PlanType,
} from '../../types/models'
import { getMealAvailability } from '../../lib/availability'
import { en } from '../../i18n/en'
import { isLocalWriteEcho, isRemoteCellChange } from '../../lib/cellChanges'
import { createId } from '../../lib/id'
import { scrollFocusedFieldIntoView } from '../../lib/scrollFocusedField'
import { MealPickerPanel } from './MealPickerPanel'

type PopoverAnchor = {
  bottom: number
  left: number
}

type EditableDishDraft = CellDishDraft & {
  key: string
  detailsOpen: boolean
}

const maxDishesPerCell = 10

function createDraft(draft: Partial<CellDishDraft> = {}): EditableDishDraft {
  return {
    key: createId(),
    id: draft.id,
    title: draft.title ?? '',
    details: draft.details,
    mealId: draft.mealId,
    detailsOpen: Boolean(draft.details),
  }
}

function expandDrafts(drafts: EditableDishDraft[]): EditableDishDraft[] {
  return drafts.flatMap((draft) => {
    const names = parseDishInput(draft.title)
    if (names.length === 0) {
      return [draft]
    }

    return names.map((name, index) =>
      index === 0
        ? { ...draft, title: name }
        : createDraft({ title: name }),
    )
  })
}

export function CellEditor({
  date,
  plan,
  slot,
  entries,
  anchor,
  presentation = 'popover',
  onCancel,
  onSaved,
  onCleared,
  onMealAdded,
}: {
  date: string
  plan: PlanType
  slot: MealSlot
  entries: PlanEntry[]
  anchor?: PopoverAnchor
  presentation?: 'popover' | 'bottomSheet'
  onCancel: () => void
  onSaved: (toastMessage?: string) => void
  onCleared: (deletedIds: string[]) => void
  onMealAdded: (name: string) => void
}) {
  const { meals, plans, pantry } = useRepositories()
  const mealsQuery = useMeals()
  const pantryQuery = usePantryItems()
  const mealLibrary = mealsQuery.data ?? []
  const pantryItems = pantryQuery.data
  const [drafts, setDrafts] = useState<EditableDishDraft[]>(() =>
    entries.length > 0
      ? entries.map((entry) => createDraft(entry))
      : [createDraft()],
  )
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [copyMessage, setCopyMessage] = useState<string>()
  const [browseOpen, setBrowseOpen] = useState(false)
  const [suggestionsOpenFor, setSuggestionsOpenFor] = useState<string>()
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1)
  const [addingMissing, setAddingMissing] = useState(false)
  const [availabilityError, setAvailabilityError] = useState<string>()
  const [availabilityMessage, setAvailabilityMessage] = useState<string>()
  const [focusDraftKey, setFocusDraftKey] = useState<string>()
  const [remoteCellChanged, setRemoteCellChanged] = useState(false)
  const [suggestionListMaxHeight, setSuggestionListMaxHeight] = useState(176)
  const knownIds = useRef(entries.map((entry) => entry.id))
  const localWriteIds = useRef(new Set<string>())
  const nameInputRefs = useRef(new Map<string, HTMLInputElement>())
  const browseButtonRef = useRef<HTMLButtonElement | null>(null)
  const suggestionBlurTimeout = useRef<number | undefined>(undefined)

  const availabilityByDraft = useMemo(
    () =>
      drafts.map((draft) => {
        const normalizedTitle = draft.title.trim().toLowerCase()
        const meal =
          mealLibrary.find((candidate) => candidate.id === draft.mealId) ??
          mealLibrary.find(
            (candidate) =>
              candidate.name.toLowerCase() === normalizedTitle,
          )
        return {
          meal,
          availability:
            meal && pantryItems
              ? getMealAvailability(meal, pantryItems)
              : undefined,
        }
      }),
    [drafts, mealLibrary, pantryItems],
  )
  const missingItems = [
    ...new Map(
      availabilityByDraft.flatMap(({ availability }) => [
        ...(availability?.outItems ?? []),
        ...(availability?.lowItems ?? []),
      ]).map((item) => [item.id, item]),
    ).values(),
  ]

  const isBottomSheet = presentation === 'bottomSheet'
  const top =
    !isBottomSheet && anchor
      ? Math.max(8, Math.min(anchor.bottom + 8, window.innerHeight - 360))
      : undefined
  const left =
    !isBottomSheet && anchor
      ? Math.max(8, Math.min(anchor.left, window.innerWidth - 376))
      : undefined

  useEffect(() => {
    if (!focusDraftKey) {
      return
    }
    nameInputRefs.current.get(focusDraftKey)?.focus()
    setFocusDraftKey(undefined)
  }, [drafts, focusDraftKey])

  useEffect(() => {
    if (!suggestionsOpenFor) {
      return
    }

    const updateSuggestionHeight = () => {
      const input = nameInputRefs.current.get(suggestionsOpenFor)
      if (!input) return
      const rect = input.getBoundingClientRect()
      const viewport = window.visualViewport
      const viewportTop = viewport?.offsetTop ?? 0
      const viewportBottom =
        viewportTop + (viewport?.height ?? window.innerHeight)
      const available = Math.floor(viewportBottom - rect.bottom - 8)
      setSuggestionListMaxHeight(
        Math.max(44, Math.min(176, available)),
      )
    }

    updateSuggestionHeight()
    window.requestAnimationFrame(updateSuggestionHeight)
    const timeout = window.setTimeout(updateSuggestionHeight, 350)
    window.addEventListener('resize', updateSuggestionHeight)
    window.visualViewport?.addEventListener('resize', updateSuggestionHeight)
    window.visualViewport?.addEventListener('scroll', updateSuggestionHeight)
    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('resize', updateSuggestionHeight)
      window.visualViewport?.removeEventListener('resize', updateSuggestionHeight)
      window.visualViewport?.removeEventListener('scroll', updateSuggestionHeight)
    }
  }, [suggestionsOpenFor])

  useEffect(
    () =>
      changeBus.on('plan_entries', (event) => {
        if (
          isRemoteCellChange(event, { date, plan, slot }) &&
          !isLocalWriteEcho(event, localWriteIds.current)
        ) {
          setRemoteCellChanged(true)
        }
      }),
    [date, plan, slot],
  )

  useEffect(
    () => () => {
      if (suggestionBlurTimeout.current !== undefined) {
        window.clearTimeout(suggestionBlurTimeout.current)
      }
    },
    [],
  )

  function updateDraft(key: string, patch: Partial<EditableDishDraft>) {
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key ? { ...draft, ...patch } : draft,
      ),
    )
    setError(undefined)
    setAvailabilityError(undefined)
    setAvailabilityMessage(undefined)
    setCopyMessage(undefined)
  }

  function addDish() {
    if (drafts.length >= maxDishesPerCell) {
      setError(en.editor.maxDishes(maxDishesPerCell))
      return
    }
    const draft = createDraft()
    setDrafts((current) => [...current, draft])
    setFocusDraftKey(draft.key)
    setSuggestionsOpenFor(draft.key)
  }

  function removeDish(key: string) {
    setDrafts((current) => current.filter((draft) => draft.key !== key))
  }

  function chooseSuggestion(draft: EditableDishDraft, meal: Meal) {
    const separatorIndex = draft.title.lastIndexOf('+')
    const title =
      separatorIndex >= 0
        ? `${draft.title.slice(0, separatorIndex + 1)} ${meal.name}`
        : meal.name
    updateDraft(draft.key, {
      title,
      mealId: separatorIndex >= 0 ? undefined : meal.id,
    })
  }

  function suggestionsFor(draft: EditableDishDraft): Meal[] {
    const query = draft.title
      .slice(draft.title.lastIndexOf('+') + 1)
      .trim()
      .toLowerCase()
    return mealLibrary
      .filter((meal) => !query || meal.name.toLowerCase().includes(query))
      .sort(
        (first, second) =>
          Number(second.favorite) - Number(first.favorite) ||
          (second.lastUsedAt ?? '').localeCompare(first.lastUsedAt ?? '') ||
          first.name.localeCompare(second.name),
      )
      .slice(0, 4)
  }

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

  function handleNameKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    draft: EditableDishDraft,
  ) {
    const suggestions = suggestionsFor(draft)
    if (event.key === 'ArrowDown' && suggestions.length > 0) {
      event.preventDefault()
      setSuggestionsOpenFor(draft.key)
      setActiveSuggestionIndex((index) =>
        index >= suggestions.length - 1 ? 0 : index + 1,
      )
      return
    }
    if (event.key === 'ArrowUp' && suggestions.length > 0) {
      event.preventDefault()
      setSuggestionsOpenFor(draft.key)
      setActiveSuggestionIndex((index) =>
        index <= 0 ? suggestions.length - 1 : index - 1,
      )
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const selectedSuggestion =
        suggestionsOpenFor === draft.key && activeSuggestionIndex >= 0
          ? suggestions[activeSuggestionIndex]
          : undefined
      if (selectedSuggestion) {
        const separatorIndex = draft.title.lastIndexOf('+')
        if (separatorIndex >= 0) {
          const completedDraft: EditableDishDraft = {
            ...draft,
            title: `${draft.title.slice(0, separatorIndex + 1)} ${selectedSuggestion.name}`,
            mealId: undefined,
          }
          const completedDrafts = drafts.map((candidate) =>
            candidate.key === draft.key ? completedDraft : candidate,
          )
          void save(expandDrafts(completedDrafts))
          return
        }
        chooseSuggestion(draft, selectedSuggestion)
        setSuggestionsOpenFor(undefined)
        setActiveSuggestionIndex(-1)
        return
      }
      void save(expandDrafts(drafts))
    }
  }

  function closeMealPicker() {
    setBrowseOpen(false)
    window.requestAnimationFrame(() => browseButtonRef.current?.focus())
  }

  function toggleMealFromPicker(meal: Meal, created: boolean) {
    const matchesMeal = (draft: EditableDishDraft) =>
      draft.mealId === meal.id ||
      draft.title.trim().toLowerCase() === meal.name.toLowerCase()
    if (drafts.some(matchesMeal)) {
      setDrafts((current) => {
        const index = current.findIndex(matchesMeal)
        return index < 0
          ? current
          : current.filter((_, draftIndex) => draftIndex !== index)
      })
      return
    }

    if (drafts.length >= maxDishesPerCell) {
      setError(en.editor.maxDishes(maxDishesPerCell))
      return
    }
    const draft = createDraft({
      title: meal.name,
      details: meal.notes,
      mealId: meal.id,
    })
    setDrafts((current) => [...current, draft])
    if (created) {
      onMealAdded(meal.name)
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
    const copyDrafts = drafts
      .filter((draft) => draft.title.trim())
      .map((draft) => ({
        title: draft.title.trim(),
        details: draft.details?.trim() || undefined,
        mealId: draft.mealId,
      }))
    if (saving || copyDrafts.length === 0) {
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
      const copied = await copyCellToPlan(
        plans,
        date,
        destinationPlan,
        slot,
        copyDrafts,
        () => window.confirm(en.editor.copyToPlanConfirm(destinationLabel)),
      )
      if (!copied) {
        return
      }

      setCopyMessage(en.editor.copyToPlanSuccess(destinationLabel))
    } catch {
      setError(en.editor.copyToPlanError)
    } finally {
      setSaving(false)
    }
  }

  async function save(sourceDrafts: EditableDishDraft[] = drafts) {
    if (saving) {
      return
    }

    const expandedDrafts = expandDrafts(sourceDrafts)
    const nonEmptyDrafts = expandedDrafts.filter((draft) => draft.title.trim())
    if (nonEmptyDrafts.length > maxDishesPerCell) {
      setError(en.editor.maxDishes(maxDishesPerCell))
      return
    }

    setSaving(true)
    setError(undefined)
    try {
      const createdNames: string[] = []
      const cellDrafts: CellDishDraft[] = []
      for (const draft of nonEmptyDrafts) {
        const { meal, created } = await findOrCreateMeal(
          meals,
          draft.title,
          plan,
          slot,
        )
        if (created && !createdNames.some((name) => name.toLowerCase() === meal.name.toLowerCase())) {
          createdNames.push(meal.name)
        }
        cellDrafts.push({
          id: draft.id ?? draft.key,
          title: meal.name,
          details: draft.details?.trim() || undefined,
          mealId: meal.id,
        })
      }
      localWriteIds.current = new Set(
        cellDrafts.flatMap((draft) => (draft.id ? [draft.id] : [])),
      )
      await plans.saveCell(date, plan, slot, cellDrafts, knownIds.current)
      const toastMessage =
        createdNames.length === 1
          ? en.meals.addedToLibrary(createdNames[0] ?? '')
          : createdNames.length > 1
            ? en.meals.addedMultipleToLibrary(createdNames.length)
            : undefined
      onSaved(toastMessage)
    } catch {
      setError(en.editor.saveError)
      setSaving(false)
    } finally {
      localWriteIds.current.clear()
    }
  }

  async function clear() {
    if (entries.length === 0 || saving) {
      return
    }

    setSaving(true)
    setError(undefined)
    localWriteIds.current = new Set(knownIds.current)
    try {
      const { deletedIds } = await plans.saveCell(
        date,
        plan,
        slot,
        [],
        knownIds.current,
      )
      onCleared(deletedIds)
    } catch {
      setError(en.editor.clearError)
      setSaving(false)
    } finally {
      localWriteIds.current.clear()
    }
  }

  function availabilityLabel(
    meal: Meal | undefined,
    availability: ReturnType<typeof getMealAvailability> | undefined,
  ): string {
    if (!meal || !availability || availability.status === 'none') {
      return ''
    }
    if (availability.status === 'ok') {
      return `${meal.name}: ${en.meals.ingredientsInStock}`
    }
    const out =
      availability.outItems.length > 0
        ? en.meals.availabilityOut(
            availability.outItems.length,
            availability.outItems.map((item) => item.name).join(', '),
          )
        : ''
    const low =
      availability.lowItems.length > 0
        ? en.meals.availabilityLow(
            availability.lowItems.length,
            availability.lowItems.map((item) => item.name).join(', '),
          )
        : ''
    return `${meal.name}: ${[out, low].filter(Boolean).join(' · ')}`
  }

  const editor = (
    <div
      role="dialog"
      aria-modal={isBottomSheet || undefined}
      aria-hidden={browseOpen || undefined}
      aria-labelledby={
        isBottomSheet ? 'cell-editor-mobile-title' : 'cell-editor-title'
      }
      className={
        isBottomSheet
          ? 'bottom-sheet-enter flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden rounded-none bg-white pt-[env(safe-area-inset-top)] shadow-xl'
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
      {isBottomSheet && (
        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-slate-200 px-3 py-2">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
          >
            {en.editor.cancel}
          </button>
          <h2
            id="cell-editor-mobile-title"
            className="max-w-[52vw] truncate text-center text-base font-semibold text-slate-900"
          >
            {entries.length > 0 ? en.editor.editTitle : en.editor.addTitle}
          </h2>
          <button
            type="submit"
            form="cell-editor-form"
            disabled={saving}
            className="min-h-11 justify-self-end rounded-lg bg-[#426d4c] px-3 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
          >
            {en.editor.save}
          </button>
        </header>
      )}
      {!isBottomSheet && (
        <h2 id="cell-editor-title" className="text-lg font-semibold text-slate-900">
          {entries.length > 0 ? en.editor.editTitle : en.editor.addTitle}
        </h2>
      )}
      <form
        id="cell-editor-form"
        className={
          isBottomSheet
            ? 'min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] [scroll-padding-block:1rem]'
            : 'mt-4 space-y-4'
        }
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
        onFocusCapture={(event) =>
          scrollFocusedFieldIntoView(event.target)
        }
      >
        {remoteCellChanged && (
          <p
            role="status"
            className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900"
          >
            {en.editor.remoteCellChange}
          </p>
        )}
        <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
        <QueryNotice error={pantryQuery.error} onRetry={pantryQuery.refetch} />
        {mealsQuery.loading && !mealsQuery.data && (
          <p role="status" className="text-sm text-slate-500">
            {en.meals.loading}
          </p>
        )}
        <div className="space-y-4">
          {drafts.map((draft, index) => {
            const suggestions = suggestionsFor(draft)
            const showSuggestions =
              suggestionsOpenFor === draft.key && suggestions.length > 0
            const rowAvailability = availabilityByDraft[index]
            const dotClass =
              rowAvailability?.availability?.status === 'ok'
                ? 'bg-emerald-600'
                : rowAvailability?.availability?.status === 'warn'
                  ? 'bg-amber-500'
                  : rowAvailability?.availability?.status === 'bad'
                    ? 'bg-red-600'
                    : ''
            const suggestionListId = `cell-dish-suggestions-${draft.key}`
            return (
              <section
                key={draft.key}
                className="space-y-2 rounded-lg border border-slate-200 p-3"
              >
                <div className="flex items-center gap-2">
                  <label
                    htmlFor={`cell-dish-name-${draft.key}`}
                    className="sr-only"
                  >
                    {en.editor.dishName(index + 1)}
                  </label>
                  <div className="relative min-w-0 flex-1">
                    <input
                      ref={(input) => {
                        if (input) {
                          nameInputRefs.current.set(draft.key, input)
                        } else {
                          nameInputRefs.current.delete(draft.key)
                        }
                      }}
                      id={`cell-dish-name-${draft.key}`}
                      type="text"
                      enterKeyHint="done"
                      role="combobox"
                      aria-label={en.editor.dishName(index + 1)}
                      aria-autocomplete="list"
                      aria-expanded={showSuggestions}
                      aria-controls={showSuggestions ? suggestionListId : undefined}
                      aria-activedescendant={
                        showSuggestions && activeSuggestionIndex >= 0
                          ? `${suggestionListId}-${activeSuggestionIndex}`
                          : undefined
                      }
                      autoComplete="off"
                      autoFocus={index === 0 && entries.length === 0}
                      value={draft.title}
                      placeholder={en.editor.dishNamePlaceholder}
                      onFocus={() => {
                        if (suggestionBlurTimeout.current !== undefined) {
                          window.clearTimeout(suggestionBlurTimeout.current)
                          suggestionBlurTimeout.current = undefined
                        }
                        setSuggestionsOpenFor(draft.key)
                        setActiveSuggestionIndex(-1)
                      }}
                      onBlur={() => {
                        setDrafts((current) => expandDrafts(current))
                        suggestionBlurTimeout.current = window.setTimeout(
                          () => {
                            setSuggestionsOpenFor((current) =>
                              current === draft.key ? undefined : current,
                            )
                            setActiveSuggestionIndex(-1)
                            suggestionBlurTimeout.current = undefined
                          },
                          150,
                        )
                      }}
                      onChange={(event) => {
                        updateDraft(draft.key, {
                          title: event.currentTarget.value,
                          mealId: undefined,
                        })
                        setActiveSuggestionIndex(-1)
                      }}
                      onKeyDown={(event) => handleNameKeyDown(event, draft)}
                      className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                    />
                    {showSuggestions && (
                      <ul
                        id={suggestionListId}
                        role="listbox"
                        aria-label={en.meals.searchLabel}
                        style={{ maxHeight: `${suggestionListMaxHeight}px` }}
                        className="absolute inset-x-0 top-full z-10 mt-1 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                      >
                        {suggestions.map((meal, suggestionIndex) => (
                          <li
                            key={meal.id}
                            id={`${suggestionListId}-${suggestionIndex}`}
                            role="option"
                            aria-selected={
                              activeSuggestionIndex === suggestionIndex
                            }
                            onPointerDown={(event) => event.preventDefault()}
                            onMouseEnter={() =>
                              setActiveSuggestionIndex(suggestionIndex)
                            }
                            onClick={() => {
                              if (suggestionBlurTimeout.current !== undefined) {
                                window.clearTimeout(
                                  suggestionBlurTimeout.current,
                                )
                                suggestionBlurTimeout.current = undefined
                              }
                              chooseSuggestion(draft, meal)
                              setSuggestionsOpenFor(undefined)
                              setActiveSuggestionIndex(-1)
                            }}
                            className={[
                              'flex min-h-11 cursor-pointer items-center px-3 py-2 text-sm text-slate-800',
                              activeSuggestionIndex === suggestionIndex
                                ? 'bg-[#eef4ed]'
                                : 'hover:bg-[#eef4ed]',
                            ].join(' ')}
                          >
                            {meal.name}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {dotClass && (
                    <span
                      role="img"
                      aria-label={availabilityLabel(
                        rowAvailability?.meal,
                        rowAvailability?.availability,
                      )}
                      className={`size-2.5 shrink-0 rounded-full ${dotClass}`}
                    />
                  )}
                  <button
                    type="button"
                    aria-label={en.editor.removeDish(draft.title || index + 1)}
                    disabled={saving}
                    onClick={() => removeDish(draft.key)}
                    className="grid size-11 shrink-0 place-items-center rounded-lg text-xl text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                  >
                    ×
                  </button>
                </div>
                {draft.detailsOpen ? (
                  <textarea
                    aria-label={en.editor.detailsForDish(draft.title || index + 1)}
                    rows={2}
                    value={draft.details ?? ''}
                    placeholder={en.editor.details}
                    onChange={(event) =>
                      updateDraft(draft.key, {
                        details: event.currentTarget.value,
                      })
                    }
                    className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => updateDraft(draft.key, { detailsOpen: true })}
                    className="min-h-8 rounded px-1 text-xs font-medium text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                  >
                    {en.editor.addDetails}
                  </button>
                )}
              </section>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={addDish}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            {en.editor.addDish}
          </button>
          <button
            ref={browseButtonRef}
            type="button"
            disabled={saving}
            onClick={() => setBrowseOpen(true)}
            className="min-h-11 rounded-lg px-3 text-sm font-medium text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            {en.meals.browseMeals}
          </button>
        </div>

        {availabilityByDraft.some(
          ({ availability }) => availability && availability.status !== 'none',
        ) && (
          <div className="space-y-1 rounded-lg bg-[#f5f7f5] p-3">
            {availabilityByDraft.map(({ meal, availability }, index) => {
              const label = availabilityLabel(meal, availability)
              if (!label) {
                return null
              }
              const status = availability?.status
              const dot =
                status === 'ok'
                  ? 'bg-emerald-600'
                  : status === 'warn'
                    ? 'bg-amber-500'
                    : 'bg-red-600'
              return (
                <p
                  key={drafts[index]?.key ?? index}
                  className="flex items-start gap-2 text-xs text-slate-700"
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1 size-2 shrink-0 rounded-full ${dot}`}
                  />
                  {label}
                </p>
              )
            })}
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

        <div
          className={[
            'flex flex-wrap justify-end gap-2',
            isBottomSheet
              ? 'sticky bottom-0 border-t border-slate-200 bg-white px-5 py-2 pb-[env(safe-area-inset-bottom)]'
              : '',
          ].join(' ')}
        >
          {entries.length > 0 && (
            <button
              type="button"
              disabled={saving || !drafts.some((draft) => draft.title.trim())}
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
            disabled={entries.length === 0 || saving}
            onClick={() => void clear()}
            className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {en.editor.clear}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className={[
              'min-h-11 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60',
              isBottomSheet ? 'hidden' : '',
            ].join(' ')}
          >
            {en.editor.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className={[
              'min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60',
              isBottomSheet ? 'hidden' : '',
            ].join(' ')}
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
          className="fixed inset-0 z-[60] flex items-end bg-slate-950/35 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] min-[900px]:hidden"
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
          selectedDishes={drafts.map(({ title, mealId }) => ({
            title,
            mealId,
          }))}
          onClose={closeMealPicker}
          onToggle={toggleMealFromPicker}
        />
      )}
    </>,
    document.body,
  )
}
