import { format, parseISO } from 'date-fns'
import type { MealSlot, PlanEntry } from '../../types/models'
import { getWeekDays } from '../../lib/dates'
import { en } from '../../i18n/en'

const mealSlots: Array<{ slot: MealSlot; label: string }> = [
  { slot: 'breakfast', label: en.planner.slots.breakfast },
  { slot: 'lunch', label: en.planner.slots.lunch },
  { slot: 'snack', label: en.planner.slots.snacks },
  { slot: 'dinner', label: en.planner.slots.dinner },
]

function getCellKey(date: string, slot: MealSlot): string {
  return `${date}|${slot}`
}

export function WeekGrid({
  weekStart,
  locale = 'en',
  entries,
}: {
  weekStart: string
  locale?: string
  entries: PlanEntry[]
}) {
  const days = getWeekDays(weekStart)
  const today = format(new Date(), 'yyyy-MM-dd')
  const entriesByCell = new Map(
    entries.map((entry) => [
      getCellKey(entry.date, entry.slot),
      entry,
    ]),
  )

  const weekdayFormatter = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
  })
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  })

  return (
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
                return (
                  <td
                    key={day}
                    className={[
                      'h-28 border-b border-l border-slate-200 p-2 align-top',
                      isToday ? 'bg-[#f8faf7]' : 'bg-white',
                    ].join(' ')}
                  >
                    {entry ? (
                      <div className="min-h-24 rounded-lg px-2 py-1">
                        <p className="break-words text-sm font-semibold text-slate-900">
                          {entry.title}
                        </p>
                        {entry.details && (
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">
                            {entry.details}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="grid min-h-24 place-items-center">
                        <span
                          aria-hidden="true"
                          className="text-xl font-light text-slate-300"
                        >
                          +
                        </span>
                        <span className="sr-only">{en.planner.emptyCell}</span>
                      </div>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
