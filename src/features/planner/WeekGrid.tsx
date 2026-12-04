import { format, parseISO } from 'date-fns'
import { useCallback, useRef, useState } from 'react'
import type { MealSlot, PlanEntry, PlanType } from '../../types/models'
import { Toast } from '../../components/Toast'
import { QueryNotice } from '../../components/QueryNotice'
import { useMeals, usePantryItems } from '../../data/hooks'
import { getCellAvailability } from '../../lib/availability'
import { getWeekDays } from '../../lib/dates'
import { en } from '../../i18n/en'
import { CellEditor } from './CellEditor'
import { mealSlots } from './mealSlots'
import { PlanEntryUndoToast } from './PlanEntryUndoToast'

type EditingCell = {
  date: string
  slot: MealSlot
  anchor: { bottom: number; left: number }
}

function getCellKey(date: string, slot: MealSlot): string {
  return `${date}|${slot}`
}

export function WeekGrid({
  weekStart,
  plan,
  locale = 'en',
  entries,
  isEmptyWeek = false,
}: {
  weekStart: string
  plan: PlanType
  locale?: string
  entries: PlanEntry[]
  isEmptyWeek?: boolean
}) {
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null)
  const [undoEntryIds, setUndoEntryIds] = useState<string[] | null>(null)
  const [addedMealToast, setAddedMealToast] = useState<string>()
  const mealsQuery = useMeals()
  const pantryQuery = usePantryItems()
  const meals = mealsQuery.data ?? []
  const pantryItems = pantryQuery.data ?? []
  const [activeCellKey, setActiveCellKey] = useState(() =>
    getCellKey(weekStart, mealSlots[0]?.slot ?? 'breakfast'),
  )
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const cellButtonsRef = useRef(new Map<string, HTMLButtonElement>())
  const days = getWeekDays(weekStart)
  const today = format(new Date(), 'yyyy-MM-dd')
  const firstSlot = mealSlots[0]?.slot ?? 'breakfast'
  const activeCellIsInWeek = days.some((day) =>
    mealSlots.some(
      ({ slot }) => getCellKey(day, slot) === activeCellKey,
    ),
  )
  const tabStopCellKey = activeCellIsInWeek
    ? activeCellKey
    : getCellKey(days[0] ?? weekStart, firstSlot)
  const entriesByCell = new Map<string, PlanEntry[]>()
  for (const entry of entries) {
    const key = getCellKey(entry.date, entry.slot)
    entriesByCell.set(key, [...(entriesByCell.get(key) ?? []), entry])
  }
  for (const cellEntries of entriesByCell.values()) {
    cellEntries.sort(
      (first, second) =>
        first.order - second.order ||
        first.createdAt.localeCompare(second.createdAt),
    )
  }

  const weekdayFormatter = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
  })
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  })

  const closeEditor = useCallback(() => {
    setEditingCell(null)
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }, [])

  const handleSaved = useCallback((toastMessage?: string) => {
    setEditingCell(null)
    setAddedMealToast(toastMessage)
    if (toastMessage) {
      setUndoEntryIds(null)
    }
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }, [])

  const handleMealAdded = useCallback((name: string) => {
    setUndoEntryIds(null)
    setAddedMealToast(en.meals.addedToLibrary(name))
  }, [])

  const handleCleared = useCallback((ids: string[]) => {
    setEditingCell(null)
    setUndoEntryIds(ids)
    setAddedMealToast(undefined)
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }, [])

  const dismissUndo = useCallback(() => {
    setUndoEntryIds(null)
  }, [])

  const dismissAddedMealToast = useCallback(() => {
    setAddedMealToast(undefined)
  }, [])

  function openCell(date: string, slot: MealSlot, button: HTMLButtonElement) {
    const rect = button.getBoundingClientRect()
    triggerRef.current = button
    setEditingCell({
      date,
      slot,
      anchor: {
        bottom: rect.bottom,
        left: rect.left,
      },
    })
  }

  function openFirstCell() {
    const date = days[0]
    if (!date) {
      return
    }

    const button = cellButtonsRef.current.get(getCellKey(date, firstSlot))
    if (button) {
      button.focus()
      openCell(date, firstSlot, button)
    }
  }

  function moveFocus(
    event: React.KeyboardEvent<HTMLButtonElement>,
    date: string,
    slot: MealSlot,
  ) {
    const direction = {
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
    }[event.key]
    if (!direction) {
      return
    }

    event.preventDefault()
    const dayIndex = days.indexOf(date)
    const slotIndex = mealSlots.findIndex((item) => item.slot === slot)
    const nextDate = days[dayIndex + direction[0]]
    const nextSlot = mealSlots[slotIndex + direction[1]]?.slot
    if (!nextDate || !nextSlot) {
      return
    }

    const nextKey = getCellKey(nextDate, nextSlot)
    setActiveCellKey(nextKey)
    cellButtonsRef.current.get(nextKey)?.focus()
  }

  return (
    <>
      <div className="hidden min-[900px]:block">
        <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
        <QueryNotice error={pantryQuery.error} onRetry={pantryQuery.refetch} />
      </div>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white min-[900px]:block">
        {isEmptyWeek && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3"
          >
            <p className="text-sm text-slate-700">{en.planner.emptyWeek}</p>
            <button
              type="button"
              onClick={openFirstCell}
              className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              {en.planner.addFirstMeal}
            </button>
          </div>
        )}
        <table
          aria-label={en.planner.weekGridLabel}
          className="w-full min-w-[900px] table-fixed border-separate border-spacing-0"
        >
          <colgroup>
            <col className="w-32" />
            {days.map((day) => (
              <col key={day} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 top-0 z-20 border-b border-slate-200 bg-[#f5f7f5] p-3 text-left"
              >
                <span className="sr-only">{en.planner.mealSlotHeading}</span>
              </th>
              {days.map((day) => {
                const date = parseISO(day)
                const isToday = day === today
                return (
                  <th
                    key={day}
                    scope="col"
                    aria-current={isToday ? 'date' : undefined}
                    className={[
                      'sticky top-0 z-10 border-b border-l border-slate-200 px-3 py-3 text-left',
                      isToday ? 'bg-[#edf4ec]' : 'bg-[#f5f7f5]',
                    ].join(' ')}
                  >
                    <span className="block text-xs font-medium uppercase tracking-wide text-slate-500">
                      {weekdayFormatter.format(date)}
                    </span>
                    <span className="mt-1 block text-sm font-semibold text-slate-800">
                      {dateFormatter.format(date)}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {mealSlots.map(({ slot, label }) => (
              <tr key={slot}>
                <th
                  scope="row"
                  className="sticky left-0 z-[1] border-b border-slate-200 bg-[#f5f7f5] px-3 py-3 text-left text-sm font-medium text-slate-700"
                >
                  {label}
                </th>
                {days.map((day) => {
                  const cellEntries = entriesByCell.get(getCellKey(day, slot)) ?? []
                  const visibleEntries = cellEntries.slice(0, 4)
                  const moreCount = cellEntries.length - visibleEntries.length
                  const availability = getCellAvailability(
                    cellEntries,
                    meals,
                    pantryItems,
                  )
                  const availabilityLabel =
                    availability.status === 'bad'
                      ? en.meals.availabilityBad
                      : availability.status === 'warn'
                        ? en.meals.availabilityWarn
                        : availability.status === 'ok'
                          ? en.meals.ingredientsInStock
                          : undefined
                  const availabilityDotClass =
                    availability.status === 'bad'
                      ? 'bg-red-600'
                      : availability.status === 'warn'
                        ? 'bg-amber-500'
                        : availability.status === 'ok'
                          ? 'bg-emerald-600'
                          : ''
                  const isToday = day === today
                  const date = parseISO(day)
                  const cellKey = getCellKey(day, slot)
                  const cellLabel = [
                    en.planner.editEntryLabel,
                    `${weekdayFormatter.format(date)} ${dateFormatter.format(date)}`,
                    label,
                    cellEntries.map((entry) => entry.title).join(', ') ||
                      en.planner.emptyCell,
                    availabilityLabel,
                  ]
                    .filter(Boolean)
                    .join(': ')

                  return (
                    <td
                      key={day}
                      className={[
                        'h-28 border-b border-l border-slate-200 p-2 align-top',
                        isToday ? 'bg-[#f8faf7]' : 'bg-white',
                      ].join(' ')}
                    >
                      <button
                        type="button"
                        ref={(button) => {
                          if (button) {
                            cellButtonsRef.current.set(cellKey, button)
                          } else {
                            cellButtonsRef.current.delete(cellKey)
                          }
                        }}
                        tabIndex={tabStopCellKey === cellKey ? 0 : -1}
                        aria-label={cellLabel}
                        onFocus={() => setActiveCellKey(cellKey)}
                        onKeyDown={(event) => moveFocus(event, day, slot)}
                        onClick={(event) =>
                          openCell(day, slot, event.currentTarget)
                        }
                        className="relative flex min-h-24 w-full flex-col rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                      >
                        {cellEntries.length === 1 && cellEntries[0] ? (
                          <span className="w-full pr-5">
                            <span className="block break-words text-sm font-semibold text-slate-900">
                              {cellEntries[0].title}
                            </span>
                            {cellEntries[0].details && (
                              <span className="mt-1 line-clamp-2 block text-xs leading-5 text-slate-500">
                                {cellEntries[0].details}
                              </span>
                            )}
                          </span>
                        ) : cellEntries.length > 1 ? (
                          <span className="w-full pr-5">
                            {visibleEntries.map((entry) => (
                              <span
                                key={entry.id}
                                title={entry.title}
                                className="block truncate text-sm font-semibold text-slate-900"
                              >
                                {entry.title}
                              </span>
                            ))}
                            {moreCount > 0 && (
                              <span className="block text-xs font-medium text-slate-500">
                                {en.planner.moreDishes(moreCount)}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="grid min-h-24 w-full place-items-center">
                            <span
                              aria-hidden="true"
                              className="text-xl font-light text-slate-300"
                            >
                              +
                            </span>
                          </span>
                        )}
                        {availabilityDotClass && (
                          <span
                            aria-hidden="true"
                            className={`absolute right-3 top-3 size-2.5 rounded-full ${availabilityDotClass}`}
                          />
                        )}
                      </button>
                      {editingCell?.date === day && editingCell.slot === slot && (
                        <CellEditor
                          key={getCellKey(day, slot)}
                          date={day}
                          plan={plan}
                          slot={slot}
                          entries={cellEntries}
                          anchor={editingCell.anchor}
                          onCancel={closeEditor}
                          onSaved={handleSaved}
                          onCleared={handleCleared}
                          onMealAdded={handleMealAdded}
                        />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {undoEntryIds && undoEntryIds.length > 0 && (
        <PlanEntryUndoToast
          key={undoEntryIds.join('|')}
          entryIds={undoEntryIds}
          onDismiss={dismissUndo}
        />
      )}
      {addedMealToast && (
        <Toast
          key={addedMealToast}
          message={addedMealToast}
          onDismiss={dismissAddedMealToast}
        />
      )}
    </>
  )
}
