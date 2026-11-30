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
import { getWeekDays } from '../../lib/dates'
import { Toast } from '../../components/Toast'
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
  const [undoEntry, setUndoEntry] = useState<PlanEntry | null>(null)
  const [addedMealName, setAddedMealName] = useState<string>()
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

  const closeEditor = useCallback(() => {
    setEditingSlot(null)
    window.requestAnimationFrame(() => cardTriggerRef.current?.focus())
  }, [])

  const handleSaved = useCallback((name?: string) => {
    setEditingSlot(null)
    if (name) {
      setUndoEntry(null)
      setAddedMealName(name)
    }
    window.requestAnimationFrame(() => cardTriggerRef.current?.focus())
  }, [])

  const handleMealAdded = useCallback((name: string) => {
    setUndoEntry(null)
    setAddedMealName(name)
  }, [])

  const handleCleared = useCallback((entry: PlanEntry) => {
    setEditingSlot(null)
    setUndoEntry(entry)
    setAddedMealName(undefined)
    window.requestAnimationFrame(() => cardTriggerRef.current?.focus())
  }, [])

  const dismissUndo = useCallback(() => {
    setUndoEntry(null)
  }, [])

  const dismissAddedMeal = useCallback(() => {
    setAddedMealName(undefined)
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

  const editingEntry = editingSlot
    ? entries.find(
        (entry) => entry.date === selectedDay && entry.slot === editingSlot,
      )
    : undefined

  return (
    <div className="min-[900px]:hidden">
      <div
        role="group"
        aria-label={en.planner.daySelectorLabel}
        className="flex gap-2 overflow-x-auto pb-2"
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
                'flex min-h-12 min-w-12 shrink-0 flex-col items-center justify-center rounded-xl px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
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
        <p className="mb-3 text-xs text-slate-500">
          {en.planner.swipeToChangeDays}
        </p>
        <div
          className="touch-pan-y space-y-3"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={() => {
            touchStartX.current = null
          }}
        >
          {mealSlots.map(({ slot, label }) => {
            const entry = entries.find(
              (candidate) =>
                candidate.date === selectedDay && candidate.slot === slot,
            )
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
                aria-label={`${label}: ${entry?.title ?? en.planner.noMealPlanned}`}
                onClick={(event) => {
                  cardTriggerRef.current = event.currentTarget
                  setEditingSlot(slot)
                }}
                className="min-h-24 w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#cbdac9] hover:bg-[#fbfcfa] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-700">
                    {label}
                  </span>
                  {!entry && (
                    <span
                      aria-hidden="true"
                      className="text-xl font-light text-slate-300"
                    >
                      +
                    </span>
                  )}
                </span>
                {entry ? (
                  <span className="mt-2 block">
                    <span className="block break-words font-semibold text-slate-900">
                      {entry.title}
                    </span>
                    {entry.details && (
                      <span className="mt-1 line-clamp-2 block text-sm leading-5 text-slate-500">
                        {entry.details}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="mt-1 block text-sm text-slate-600">
                    {en.planner.noMealPlanned}
                  </span>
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
          weekStart={weekStart}
          plan={plan}
          slot={editingSlot}
          entry={editingEntry}
          presentation="bottomSheet"
          onCancel={closeEditor}
          onSaved={handleSaved}
          onCleared={handleCleared}
          onMealAdded={handleMealAdded}
        />
      )}

      {undoEntry && (
        <PlanEntryUndoToast
          key={undoEntry.id}
          entry={undoEntry}
          onDismiss={dismissUndo}
        />
      )}
      {addedMealName && (
        <Toast
          key={addedMealName}
          message={en.meals.addedToLibrary(addedMealName)}
          onDismiss={dismissAddedMeal}
        />
      )}
    </div>
  )
}
