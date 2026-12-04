import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import type { PlanEntry } from '../types/models'

export type PlanEntryCopy = Omit<
  PlanEntry,
  'id' | 'createdAt' | 'updatedAt' | 'deleted'
>

export function planCopyWeek(
  sourceEntries: PlanEntry[],
  targetEntries: PlanEntry[],
  fromWeekStart: string,
  toWeekStart: string,
  mode: 'replace' | 'fill_empty',
): { toInsert: PlanEntryCopy[]; toDeleteIds: string[] } {
  if (fromWeekStart === toWeekStart) {
    return { toInsert: [], toDeleteIds: [] }
  }

  const dayOffset = differenceInCalendarDays(
    parseISO(toWeekStart),
    parseISO(fromWeekStart),
  )
  const occupiedCells =
    mode === 'fill_empty'
      ? new Set(
          targetEntries.map(
            (entry) => `${entry.date}|${entry.plan}|${entry.slot}`,
          ),
        )
      : undefined

  const toInsert = sourceEntries
    .map(
      (entry): PlanEntryCopy => ({
        weekStart: toWeekStart,
        date: format(addDays(parseISO(entry.date), dayOffset), 'yyyy-MM-dd'),
        plan: entry.plan,
        slot: entry.slot,
        mealId: entry.mealId,
        title: entry.title,
        details: entry.details,
        order: entry.order,
      }),
    )
    .filter(
      (entry) =>
        !occupiedCells?.has(`${entry.date}|${entry.plan}|${entry.slot}`),
    )

  return {
    toInsert,
    toDeleteIds:
      mode === 'replace' ? targetEntries.map((entry) => entry.id) : [],
  }
}
