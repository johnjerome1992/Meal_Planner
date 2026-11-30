import { format, parseISO } from 'date-fns'
import { useCallback, useRef, useState } from 'react'
import { Toast } from '../../components/Toast'
import { useRepositories } from '../../data/DataProvider'
import type { MealSlot, PlanEntry, PlanType } from '../../types/models'
import { getWeekDays } from '../../lib/dates'
import { en } from '../../i18n/en'
import { CellEditor } from './CellEditor'

const mealSlots: Array<{ slot: MealSlot; label: string }> = [
  { slot: 'breakfast', label: en.planner.slots.breakfast },
  { slot: 'lunch', label: en.planner.slots.lunch },
  { slot: 'snack', label: en.planner.slots.snacks },
  { slot: 'dinner', label: en.planner.slots.dinner },
]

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
}: {
  weekStart: string
  plan: PlanType
  locale?: string
  entries: PlanEntry[]
}) {
  const { plans } = useRepositories()
  const [editingCell, setEditingCell] = useState<EditingCell | null>(null)
  const [undoEntry, setUndoEntry] = useState<PlanEntry | null>(null)
  const [undoError, setUndoError] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const days = getWeekDays(weekStart)
  const today = format(new Date(), 'yyyy-MM-dd')
  const entriesByCell = new Map(
    entries.map((entry) => [getCellKey(entry.date, entry.slot), entry]),
  )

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

  const handleCleared = useCallback((entry: PlanEntry) => {
    setEditingCell(null)
    setUndoError(false)
    setUndoEntry(entry)
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }, [])

  const dismissUndo = useCallback(() => {
    setUndoEntry(null)
  }, [])

  const dismissUndoError = useCallback(() => {
    setUndoError(false)
  }, [])

  const undoClear = useCallback(async () => {
    if (!undoEntry) {
      return
    }

    const timestamp = new Date().toISOString()
    try {
      await plans.upsertEntry({
        ...undoEntry,
        id: globalThis.crypto.randomUUID(),
        createdAt: timestamp,
        updatedAt: timestamp,
        deleted: false,
      })
      setUndoEntry(null)
    } catch {
      setUndoEntry(null)
      setUndoError(true)
    }
  }, [plans, undoEntry])

  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white min-[900px]:block">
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
                  const entry = entriesByCell.get(getCellKey(day, slot))
                  const isToday = day === today
                  const date = parseISO(day)
                  const cellLabel = [
                    en.planner.editEntryLabel,
                    `${weekdayFormatter.format(date)} ${dateFormatter.format(date)}`,
                    label,
                    entry?.title ?? en.planner.emptyCell,
                  ].join(': ')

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
                        aria-label={cellLabel}
                        onClick={(event) => {
                          const rect = event.currentTarget.getBoundingClientRect()
                          triggerRef.current = event.currentTarget
                          setEditingCell({
                            date: day,
                            slot,
                            anchor: {
                              bottom: rect.bottom,
                              left: rect.left,
                            },
                          })
                        }}
                        className="flex min-h-24 w-full flex-col rounded-lg px-2 py-1 text-left transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                      >
                        {entry ? (
                          <>
                            <span className="break-words text-sm font-semibold text-slate-900">
                              {entry.title}
                            </span>
                            {entry.details && (
                              <span className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                                {entry.details}
                              </span>
                            )}
                          </>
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
                      </button>
                      {editingCell?.date === day && editingCell.slot === slot && (
                        <CellEditor
                          key={getCellKey(day, slot)}
                          date={day}
                          weekStart={weekStart}
                          plan={plan}
                          slot={slot}
                          entry={entry}
                          anchor={editingCell.anchor}
                          onCancel={closeEditor}
                          onSaved={closeEditor}
                          onCleared={handleCleared}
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

      {undoEntry && (
        <Toast
          key={undoEntry.id}
          message={en.toast.entryCleared}
          actionLabel={en.toast.undo}
          onAction={() => void undoClear()}
          onDismiss={dismissUndo}
        />
      )}
      {undoError && (
        <Toast
          message={en.toast.undoError}
          role="alert"
          onDismiss={dismissUndoError}
        />
      )}
    </>
  )
}
