import { format, parseISO } from 'date-fns'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent,
} from 'react'
import type { MealSlot, PlanEntry, PlanType } from '../../types/models'
import { en } from '../../i18n/en'
import { useMeals, usePantryItems } from '../../data/hooks'
import { getCellAvailability } from '../../lib/availability'
import { getWeekDays } from '../../lib/dates'
import { Toast } from '../../components/Toast'
import { QueryNotice } from '../../components/QueryNotice'
import { CellEditor } from './CellEditor'
import { mealSlots } from './mealSlots'
import { PlanEntryUndoToast } from './PlanEntryUndoToast'

export function DayView({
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
  const days = getWeekDays(weekStart)
  const today = format(new Date(), 'yyyy-MM-dd')
  const [selectedDay, setSelectedDay] = useState(() =>
    days.includes(today) ? today : days[0],
  )
  const [editingSlot, setEditingSlot] = useState<MealSlot | null>(null)
  const [undoEntryIds, setUndoEntryIds] = useState<string[] | null>(null)
  const [addedMealToast, setAddedMealToast] = useState<string>()
  const [showSwipeHint, setShowSwipeHint] = useState(() =>
    window.localStorage.getItem('planner-swipe-hint-shown') !== 'true',
  )
  const mealsQuery = useMeals()
  const pantryQuery = usePantryItems()
  const meals = mealsQuery.data ?? []
  const pantryItems = pantryQuery.data ?? []
  const touchStartX = useRef<number | null>(null)
  const cardTriggerRef = useRef<HTMLButtonElement | null>(null)
  const cardButtonsRef = useRef(new Map<MealSlot, HTMLButtonElement>())
  const weekdayFormatter = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
  })
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  })
  const chipDateFormatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
  })

  useEffect(() => {
    setSelectedDay(days.includes(today) ? today : days[0])
  }, [weekStart, today])

  useEffect(() => {
    if (showSwipeHint) {
      window.localStorage.setItem('planner-swipe-hint-shown', 'true')
      const timeout = window.setTimeout(() => setShowSwipeHint(false), 6000)
      return () => window.clearTimeout(timeout)
    }
  }, [showSwipeHint])

  const closeEditor = useCallback(() => {
    setEditingSlot(null)
    window.requestAnimationFrame(() => cardTriggerRef.current?.focus())
  }, [])

  const handleSaved = useCallback((toastMessage?: string) => {
    setEditingSlot(null)
    setAddedMealToast(toastMessage)
    if (toastMessage) {
      setUndoEntryIds(null)
    }
    window.requestAnimationFrame(() => cardTriggerRef.current?.focus())
  }, [])

  const handleMealAdded = useCallback((name: string) => {
    setUndoEntryIds(null)
    setAddedMealToast(en.meals.addedToLibrary(name))
  }, [])

  const handleCleared = useCallback((ids: string[]) => {
    setEditingSlot(null)
    setUndoEntryIds(ids)
    setAddedMealToast(undefined)
    window.requestAnimationFrame(() => cardTriggerRef.current?.focus())
  }, [])

  const dismissUndo = useCallback(() => {
    setUndoEntryIds(null)
  }, [])

  const dismissAddedMealToast = useCallback(() => {
    setAddedMealToast(undefined)
  }, [])

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    touchStartX.current = event.changedTouches.item(0)?.clientX ?? null
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const startX = touchStartX.current
    const endX = event.changedTouches.item(0)?.clientX
    touchStartX.current = null

    if (startX === null || endX === undefined || Math.abs(startX - endX) < 40) {
      return
    }

    const direction = startX > endX ? 1 : -1
    const nextDay = days[days.indexOf(selectedDay) + direction]
    if (nextDay) {
      setSelectedDay(nextDay)
    }
  }

  function openFirstMeal() {
    const firstSlot = mealSlots[0]?.slot
    if (!firstSlot) {
      return
    }
    cardTriggerRef.current = cardButtonsRef.current.get(firstSlot) ?? null
    setEditingSlot(firstSlot)
  }

  const editingEntries = editingSlot
    ? entries.filter(
        (entry) => entry.date === selectedDay && entry.slot === editingSlot,
      )
    : []

  return (
    <div className="min-[900px]:hidden">
      <QueryNotice error={mealsQuery.error} onRetry={mealsQuery.refetch} />
      <QueryNotice error={pantryQuery.error} onRetry={pantryQuery.refetch} />
      <div
        role="group"
        aria-label={en.planner.daySelectorLabel}
        className="sticky top-[calc(var(--phone-top-bar-height)+env(safe-area-inset-top))] z-[8] -mx-3 grid grid-cols-7 gap-1 border-b border-slate-200 bg-[#f5f7f5]/95 px-3 py-2 backdrop-blur"
      >
        {days.map((day) => {
          const date = parseISO(day)
          const isSelected = day === selectedDay
          return (
            <button
              key={day}
              type="button"
              aria-pressed={isSelected}
              aria-current={day === today ? 'date' : undefined}
              aria-label={`${weekdayFormatter.format(date)} ${dateFormatter.format(date)}`}
              onClick={() => setSelectedDay(day)}
              className={[
                'flex h-12 min-w-0 flex-col items-center justify-center rounded-lg px-0 text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
                isSelected
                  ? 'bg-[#426d4c] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100',
              ].join(' ')}
            >
              <span>{weekdayFormatter.format(date)}</span>
              <span className="mt-0.5 text-sm font-semibold">
                {chipDateFormatter.format(date)}
              </span>
            </button>
          )
        })}
      </div>

      {isEmptyWeek && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"
        >
          <p className="text-sm text-slate-700">{en.planner.emptyWeek}</p>
          <button
            type="button"
            onClick={openFirstMeal}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            {en.planner.addFirstMeal}
          </button>
        </div>
      )}

      <section
        aria-label={en.planner.dayCardsLabel}
        className="mt-2"
      >
        {showSwipeHint && (
          <p
            role="status"
            className="mb-2 text-[13px] text-slate-500"
          >
            {en.planner.swipeToChangeDays}
          </p>
        )}
        <div
          className="touch-pan-y border-t border-slate-200"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => {
            touchStartX.current = null
          }}
        >
          {mealSlots.map(({ slot, label }) => {
            const cellEntries = entries
              .filter(
                (candidate) =>
                  candidate.date === selectedDay && candidate.slot === slot,
              )
              .sort(
                (first, second) =>
                  first.order - second.order ||
                  first.createdAt.localeCompare(second.createdAt),
              )
            const titles = cellEntries.map((entry) => entry.title).join(', ')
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
            return (
              <button
                key={slot}
                type="button"
                ref={(button) => {
                  if (button) {
                    cardButtonsRef.current.set(slot, button)
                  } else {
                    cardButtonsRef.current.delete(slot)
                  }
                }}
                aria-label={[
                  `${label}: ${titles || en.planner.noMealPlanned}`,
                  availabilityLabel,
                ]
                  .filter(Boolean)
                  .join(': ')}
                onClick={(event) => {
                  cardTriggerRef.current = event.currentTarget
                  setEditingSlot(slot)
                }}
                className="grid min-h-14 w-full grid-cols-[72px_minmax(0,1fr)_12px] items-center border-b border-slate-100 bg-transparent py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#426d4c]"
              >
                <span className="text-[13px] font-medium text-slate-500">
                  {label}
                </span>
                {cellEntries.length > 0 ? (
                  <span className="min-w-0 pr-2">
                    {cellEntries.map((entry) => (
                      <span key={entry.id} className="block py-0.5">
                        <span className="block break-words text-[16px] font-medium leading-5 text-slate-900">
                          {entry.title}
                        </span>
                        {entry.details && (
                          <span className="mt-0.5 block whitespace-pre-wrap break-words text-[13px] leading-4 text-slate-500">
                            {entry.details}
                          </span>
                        )}
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="text-[16px] font-medium text-slate-400">
                    + Add
                  </span>
                )}
                {availabilityDotClass ? (
                  <span
                    aria-hidden="true"
                    className={`size-2 shrink-0 justify-self-end rounded-full ${availabilityDotClass}`}
                  />
                ) : (
                  <span aria-hidden="true" />
                )}
              </button>
            )
          })}
        </div>
      </section>

      {editingSlot && (
        <CellEditor
          key={`${selectedDay}|${editingSlot}`}
          date={selectedDay}
          plan={plan}
          slot={editingSlot}
          entries={editingEntries}
          presentation="bottomSheet"
          onCancel={closeEditor}
          onSaved={handleSaved}
          onCleared={handleCleared}
          onMealAdded={handleMealAdded}
        />
      )}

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
    </div>
  )
}
