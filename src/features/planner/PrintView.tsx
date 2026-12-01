import { parseISO } from 'date-fns'
import { useEffect, useRef } from 'react'
import { en } from '../../i18n/en'
import { getWeekDays } from '../../lib/dates'
import type { PlanEntry, PlanType } from '../../types/models'
import { mealSlots } from './mealSlots'

export interface PrintablePlan {
  plan: PlanType
  entries: PlanEntry[]
}

function getPlanLabel(plan: PlanType): string {
  return plan === 'adults' ? en.planner.adults : en.planner.daughter
}

export function PrintView({
  plans,
  weekStart,
  weekLabel,
  locale,
  onAfterPrint,
}: {
  plans: PrintablePlan[]
  weekStart: string
  weekLabel: string
  locale: string
  onAfterPrint: () => void
}) {
  const printStarted = useRef(false)
  const days = getWeekDays(weekStart)
  const weekdayFormatter = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
  })
  const dateFormatter = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
  })

  useEffect(() => {
    const handleAfterPrint = () => {
      // Keep the guard set through StrictMode's development effect replay.
      onAfterPrint()
    }

    window.addEventListener('afterprint', handleAfterPrint)
    return () => window.removeEventListener('afterprint', handleAfterPrint)
  }, [onAfterPrint])

  useEffect(() => {
    if (plans.length > 0 && !printStarted.current) {
      printStarted.current = true
      window.print()
    }
  }, [plans])

  return (
    <div className="print-only">
      {plans.map(({ plan, entries }) => {
        const entriesByCell = new Map<string, PlanEntry[]>()
        for (const entry of entries) {
          const cellKey = `${entry.date}|${entry.slot}`
          entriesByCell.set(cellKey, [
            ...(entriesByCell.get(cellKey) ?? []),
            entry,
          ])
        }
        for (const cellEntries of entriesByCell.values()) {
          cellEntries.sort(
            (first, second) =>
              first.order - second.order ||
              first.createdAt.localeCompare(second.createdAt),
          )
        }
        const planLabel = getPlanLabel(plan)

        return (
          <section
            key={plan}
            className="print-plan-page"
            aria-label={`${planLabel} dish plan`}
          >
            <h1>{`${planLabel} dish plan: ${weekLabel}`}</h1>
            <table>
              <colgroup>
                <col className="print-slot-column" />
                {days.map((day) => (
                  <col key={day} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">{en.planner.mealSlotHeading}</th>
                  {days.map((day) => {
                    const date = parseISO(day)
                    return (
                      <th key={day} scope="col">
                        <span>{weekdayFormatter.format(date)}</span>
                        <span>{dateFormatter.format(date)}</span>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {mealSlots.map(({ slot, label }) => (
                  <tr key={slot}>
                    <th scope="row">{label}</th>
                    {days.map((day) => {
                      const cellEntries =
                        entriesByCell.get(`${day}|${slot}`) ?? []
                      return (
                        <td key={day}>
                          {cellEntries.map((entry) => (
                            <div className="print-dish" key={entry.id}>
                              <strong>{entry.title}</strong>
                              {entry.details && <p>{entry.details}</p>}
                            </div>
                          ))}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )
      })}
    </div>
  )
}
