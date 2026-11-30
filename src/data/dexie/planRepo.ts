import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import type { PlanRepository } from '../repositories'
import type { PlanEntry, PlanType } from '../../types/models'
import { db, type MealPlannerDatabase } from './db'
import { asSoftDeleted, withRecordMetadata } from './recordUtils'

export class DexiePlanRepository implements PlanRepository {
  constructor(private readonly database: MealPlannerDatabase = db) {}

  getWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]> {
    return this.database.planEntries
      .where('[weekStart+plan]')
      .equals([weekStart, plan])
      .filter((entry) => !entry.deleted)
      .toArray()
  }

  async upsertEntry(entry: PlanEntry): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.planEntries,
      this.database.meals,
      async () => {
        const updatedAt = new Date().toISOString()
        const previous = await this.database.planEntries.get(entry.id)
        const occupants = await this.database.planEntries
          .where('[date+plan+slot]')
          .equals([entry.date, entry.plan, entry.slot])
          .filter((candidate) => !candidate.deleted && candidate.id !== entry.id)
          .toArray()

        for (const occupant of occupants) {
          await this.database.planEntries.put(asSoftDeleted(occupant, updatedAt))
        }

        await this.database.planEntries.put(
          withRecordMetadata(entry, previous, updatedAt),
        )
        await this.trackMealUsage(entry, previous, updatedAt)
      },
    )
  }

  async removeEntry(id: string): Promise<void> {
    await this.database.transaction('rw', this.database.planEntries, async () => {
      const entry = await this.database.planEntries.get(id)
      if (entry) {
        await this.database.planEntries.put(asSoftDeleted(entry))
      }
    })
  }

  async clearWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]> {
    return this.database.transaction(
      'rw',
      this.database.planEntries,
      async () => {
        const entries = await this.getWeek(weekStart, plan)
        const updatedAt = new Date().toISOString()
        for (const entry of entries) {
          await this.database.planEntries.put(asSoftDeleted(entry, updatedAt))
        }
        return entries
      },
    )
  }

  async copyWeek(
    fromWeekStart: string,
    toWeekStart: string,
    plan: PlanType,
    mode: 'replace' | 'fill_empty',
  ): Promise<void> {
    if (fromWeekStart === toWeekStart) {
      return
    }

    await this.database.transaction(
      'rw',
      this.database.planEntries,
      this.database.meals,
      async () => {
        const sourceEntries = await this.getWeek(fromWeekStart, plan)
        const targetEntries = await this.getWeek(toWeekStart, plan)
        const updatedAt = new Date().toISOString()

        if (mode === 'replace') {
          for (const entry of targetEntries) {
            await this.database.planEntries.put(asSoftDeleted(entry, updatedAt))
          }
        }

        const filledCells = new Set(
          mode === 'fill_empty'
            ? targetEntries.map((entry) => this.cellKey(entry))
            : [],
        )
        const dayOffset = differenceInCalendarDays(
          parseISO(toWeekStart),
          parseISO(fromWeekStart),
        )

        for (const entry of sourceEntries) {
          const copiedEntry: PlanEntry = {
            ...entry,
            id: globalThis.crypto.randomUUID(),
            weekStart: toWeekStart,
            date: format(addDays(parseISO(entry.date), dayOffset), 'yyyy-MM-dd'),
          }
          if (
            mode === 'fill_empty' &&
            filledCells.has(this.cellKey(copiedEntry))
          ) {
            continue
          }

          await this.database.planEntries.put(
            withRecordMetadata(copiedEntry, undefined, updatedAt),
          )
          await this.trackMealUsage(copiedEntry, undefined, updatedAt)
          filledCells.add(this.cellKey(copiedEntry))
        }
      },
    )
  }

  private async trackMealUsage(
    entry: PlanEntry,
    previous: PlanEntry | undefined,
    updatedAt: string,
  ): Promise<void> {
    if (!entry.mealId) {
      return
    }

    const meal = await this.database.meals.get(entry.mealId)
    if (!meal || meal.deleted) {
      return
    }

    const shouldIncrement = !previous || previous.mealId !== entry.mealId
    await this.database.meals.put({
      ...meal,
      lastUsedAt: entry.date,
      useCount: meal.useCount + Number(shouldIncrement),
      updatedAt,
    })
  }

  private cellKey(entry: PlanEntry): string {
    return `${entry.date}|${entry.plan}|${entry.slot}`
  }
}
