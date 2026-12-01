import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns'
import type { PlanRepository } from '../repositories'
import type {
  CellDishDraft,
  MealSlot,
  PlanEntry,
  PlanType,
} from '../../types/models'
import { getWeekStart } from '../../lib/dates'
import { db, type MealPlannerDatabase } from './db'
import { asSoftDeleted, withRecordMetadata } from './recordUtils'

const slotOrder: Record<MealSlot, number> = {
  breakfast: 0,
  lunch: 1,
  snack: 2,
  dinner: 3,
}

export class DexiePlanRepository implements PlanRepository {
  constructor(private readonly database: MealPlannerDatabase = db) {}

  getWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]> {
    return this.database.planEntries
      .where('[weekStart+plan]')
      .equals([weekStart, plan])
      .filter((entry) => !entry.deleted)
      .toArray()
      .then((entries) =>
        entries.sort(
          (first, second) =>
            first.date.localeCompare(second.date) ||
            slotOrder[first.slot] - slotOrder[second.slot] ||
            first.order - second.order ||
            first.createdAt.localeCompare(second.createdAt),
        ),
      )
  }

  listCell(date: string, plan: PlanType, slot: MealSlot): Promise<PlanEntry[]> {
    return this.database.planEntries
      .where('[date+plan+slot]')
      .equals([date, plan, slot])
      .filter((entry) => !entry.deleted)
      .toArray()
      .then((entries) =>
        entries.sort(
          (first, second) =>
            first.order - second.order ||
            first.createdAt.localeCompare(second.createdAt),
        ),
      )
  }

  async upsertEntry(entry: PlanEntry): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.planEntries,
      this.database.meals,
      async () => {
        const updatedAt = new Date().toISOString()
        const previous = await this.database.planEntries.get(entry.id)
        await this.database.planEntries.put(
          withRecordMetadata(entry, previous, updatedAt),
        )
        await this.trackMealUsage(entry, previous, updatedAt)
      },
    )
  }

  async saveCell(
    date: string,
    plan: PlanType,
    slot: MealSlot,
    drafts: CellDishDraft[],
  ): Promise<{ created: PlanEntry[]; deletedIds: string[] }> {
    return this.database.transaction(
      'rw',
      this.database.planEntries,
      this.database.meals,
      this.database.settings,
      async () => {
        const existingEntries = await this.listCell(date, plan, slot)
        const existingById = new Map(
          existingEntries.map((entry) => [entry.id, entry]),
        )
        const usedIds = new Set<string>()
        const created: PlanEntry[] = []
        const updatedAt = new Date().toISOString()
        const settings = await this.database.settings.get('settings')
        const weekStart = getWeekStart(date, settings?.weekStartsOn ?? 1)

        for (const [index, draft] of drafts.entries()) {
          let previous: PlanEntry | undefined
          if (draft.id) {
            if (usedIds.has(draft.id)) {
              throw new Error(`Plan entry ${draft.id} appears more than once.`)
            }
            previous = existingById.get(draft.id)
            if (!previous) {
              throw new Error(
                `Plan entry ${draft.id} does not belong to this active cell.`,
              )
            }
            usedIds.add(draft.id)
          }

          const entry: PlanEntry = {
            id: draft.id ?? globalThis.crypto.randomUUID(),
            weekStart: previous?.weekStart ?? weekStart,
            date,
            plan,
            slot,
            mealId: draft.mealId,
            title: draft.title,
            details: draft.details,
            order: index,
            createdAt: previous?.createdAt ?? updatedAt,
            updatedAt,
            deleted: false,
          }
          const saved = withRecordMetadata(entry, previous, updatedAt)
          await this.database.planEntries.put(saved)
          await this.trackMealUsage(saved, previous, updatedAt)
          if (!previous) {
            created.push(saved)
          }
        }

        const deletedIds: string[] = []
        for (const entry of existingEntries) {
          if (!usedIds.has(entry.id)) {
            await this.database.planEntries.put(asSoftDeleted(entry, updatedAt))
            deletedIds.push(entry.id)
          }
        }

        return { created, deletedIds }
      },
    )
  }

  async restoreEntries(ids: string[]): Promise<void> {
    await this.database.transaction('rw', this.database.planEntries, async () => {
      const updatedAt = new Date().toISOString()
      for (const id of ids) {
        const entry = await this.database.planEntries.get(id)
        if (entry?.deleted) {
          await this.database.planEntries.put({
            ...entry,
            deleted: false,
            updatedAt,
          })
        }
      }
    })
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
