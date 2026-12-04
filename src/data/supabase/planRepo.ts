import { getWeekStart } from '../../lib/dates'
import { planCopyWeek } from '../../lib/copyWeekPlan'
import type {
  CellDishDraft,
  MealSlot,
  PlanEntry,
  PlanType,
} from '../../types/models'
import type { PlanRepository } from '../repositories'
import { changeBus } from './changeBus'
import { getSupabaseClient } from './client'
import {
  planEntryFromRow,
  planEntryToRow,
  type PlanEntryRow,
} from './mappers'
import { assertOnline } from './offline'

function requireRows<T>(data: unknown, description: string): T[] {
  if (!Array.isArray(data)) {
    throw new Error(`Supabase did not return ${description}.`)
  }
  return data as T[]
}

function requireRow<T>(data: unknown, description: string): T {
  if (typeof data !== 'object' || data === null) {
    throw new Error(`Supabase did not return ${description}.`)
  }
  return data as T
}

const slotOrder: Record<MealSlot, number> = {
  breakfast: 0,
  lunch: 1,
  snack: 2,
  dinner: 3,
}

export class SupabasePlanRepository implements PlanRepository {
  constructor(private readonly householdId: string) {}

  async listAll(): Promise<PlanEntry[]> {
    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('deleted', false)
      .order('week_start')
      .order('entry_date')
      .order('sort_order')
      .order('created_at')

    if (error) {
      throw error
    }
    return requireRows<PlanEntryRow>(data, 'the planned dishes').map(
      planEntryFromRow,
    )
  }

  async getWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]> {
    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('week_start', weekStart)
      .eq('plan', plan)
      .eq('deleted', false)
      .order('entry_date')
      .order('sort_order')
      .order('created_at')

    if (error) {
      throw error
    }
    return requireRows<PlanEntryRow>(data, 'the weekly plan')
      .map(planEntryFromRow)
      .sort(
        (first, second) =>
          first.date.localeCompare(second.date) ||
          slotOrder[first.slot] - slotOrder[second.slot] ||
          first.order - second.order ||
          first.createdAt.localeCompare(second.createdAt),
      )
  }

  async listCell(
    date: string,
    plan: PlanType,
    slot: MealSlot,
  ): Promise<PlanEntry[]> {
    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('entry_date', date)
      .eq('plan', plan)
      .eq('slot', slot)
      .eq('deleted', false)
      .order('sort_order')
      .order('created_at')

    if (error) {
      throw error
    }
    return requireRows<PlanEntryRow>(data, 'the planned dishes').map(
      planEntryFromRow,
    )
  }

  async upsertEntry(entry: PlanEntry): Promise<void> {
    assertOnline()
    const previous = await this.getEntry(entry.id)
    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .upsert(planEntryToRow(entry, this.householdId), { onConflict: 'id' })
      .select('*')
      .single()

    if (error) {
      throw error
    }
    const savedEntry = planEntryFromRow(
      requireRow<PlanEntryRow>(data, 'the saved planned dish'),
    )
    changeBus.emit('plan_entries')
    await this.trackMealUsage(savedEntry, previous)
  }

  async saveCell(
    date: string,
    plan: PlanType,
    slot: MealSlot,
    drafts: CellDishDraft[],
    knownIds: string[],
  ): Promise<{ created: PlanEntry[]; deletedIds: string[] }> {
    assertOnline()
    const [existingEntries, weekStartsOn] = await Promise.all([
      this.listCell(date, plan, slot),
      this.getWeekStartsOn(),
    ])
    const existingById = new Map(
      existingEntries.map((entry) => [entry.id, entry]),
    )
    const { data, error } = await getSupabaseClient().rpc('save_cell', {
      p_household: this.householdId,
      p_week_start: getWeekStart(date, weekStartsOn),
      p_date: date,
      p_plan: plan,
      p_slot: slot,
      p_drafts: drafts.map((draft) => ({
        id: draft.id ?? globalThis.crypto.randomUUID(),
        title: draft.title,
        details: draft.details ?? null,
        meal_id: draft.mealId ?? null,
      })),
      p_known_ids: knownIds,
    })

    if (error) {
      throw error
    }

    const savedEntries = requireRows<PlanEntryRow>(
      data,
      'the saved planned dishes',
    ).map(planEntryFromRow)
    const knownIdSet = new Set(knownIds)
    const savedIdSet = new Set(savedEntries.map((entry) => entry.id))
    const existingIdSet = new Set(existingEntries.map((entry) => entry.id))
    changeBus.emit('plan_entries')

    for (const entry of savedEntries) {
      await this.trackMealUsage(entry, existingById.get(entry.id))
    }

    return {
      created: savedEntries.filter((entry) => !knownIdSet.has(entry.id)),
      deletedIds: knownIds.filter(
        (id) => existingIdSet.has(id) && !savedIdSet.has(id),
      ),
    }
  }

  async restoreEntries(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return
    }
    assertOnline()
    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .update({ deleted: false })
      .eq('household_id', this.householdId)
      .in('id', ids)
      .eq('deleted', true)
      .select('id')

    if (error) {
      throw error
    }
    if (Array.isArray(data) && data.length > 0) {
      changeBus.emit('plan_entries')
    }
  }

  async removeEntry(id: string): Promise<void> {
    assertOnline()
    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .update({ deleted: true })
      .eq('household_id', this.householdId)
      .eq('id', id)
      .eq('deleted', false)
      .select('id')

    if (error) {
      throw error
    }
    if (Array.isArray(data) && data.length > 0) {
      changeBus.emit('plan_entries')
    }
  }

  async clearWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]> {
    assertOnline()
    const entries = await this.getWeek(weekStart, plan)
    if (entries.length === 0) {
      return []
    }

    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .update({ deleted: true })
      .eq('household_id', this.householdId)
      .eq('week_start', weekStart)
      .eq('plan', plan)
      .eq('deleted', false)
      .select('id')

    if (error) {
      throw error
    }
    const deletedIds = new Set(
      requireRows<{ id: string }>(data, 'the cleared planned dishes').map(
        ({ id }) => id,
      ),
    )
    if (deletedIds.size > 0) {
      changeBus.emit('plan_entries')
    }
    return entries.filter((entry) => deletedIds.has(entry.id))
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
    assertOnline()
    const [sourceEntries, targetEntries] = await Promise.all([
      this.getWeek(fromWeekStart, plan),
      this.getWeek(toWeekStart, plan),
    ])
    const planCopy = planCopyWeek(
      sourceEntries,
      targetEntries,
      fromWeekStart,
      toWeekStart,
      mode,
    )

    if (planCopy.toDeleteIds.length > 0) {
      const { error } = await getSupabaseClient()
        .from('plan_entries')
        .update({ deleted: true })
        .eq('household_id', this.householdId)
        .in('id', planCopy.toDeleteIds)
        .eq('deleted', false)

      if (error) {
        throw error
      }
      changeBus.emit('plan_entries')
    }

    if (planCopy.toInsert.length === 0) {
      return
    }

    const timestamp = new Date().toISOString()
    const entries: PlanEntry[] = planCopy.toInsert.map((copy) => ({
      ...copy,
      id: globalThis.crypto.randomUUID(),
      createdAt: timestamp,
      updatedAt: timestamp,
      deleted: false,
    }))
    const { error } = await getSupabaseClient()
      .from('plan_entries')
      .insert(entries.map((entry) => planEntryToRow(entry, this.householdId)))

    if (error) {
      throw error
    }
    changeBus.emit('plan_entries')

    for (const entry of entries) {
      await this.trackMealUsage(entry, undefined)
    }
  }

  private async getEntry(id: string): Promise<PlanEntry | undefined> {
    const { data, error } = await getSupabaseClient()
      .from('plan_entries')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('id', id)
      .maybeSingle()

    if (error) {
      throw error
    }
    return data ? planEntryFromRow(data as unknown as PlanEntryRow) : undefined
  }

  private async getWeekStartsOn(): Promise<0 | 1> {
    const { data, error } = await getSupabaseClient()
      .from('household_settings')
      .select('week_starts_on')
      .eq('household_id', this.householdId)
      .single()

    if (error) {
      throw error
    }
    if (!data || (data.week_starts_on !== 0 && data.week_starts_on !== 1)) {
      throw new Error('The household week-start setting is invalid.')
    }
    return data.week_starts_on
  }

  private async trackMealUsage(
    entry: PlanEntry,
    previous: PlanEntry | undefined,
  ): Promise<void> {
    if (!entry.mealId) {
      return
    }

    const { data, error } = await getSupabaseClient()
      .from('meals')
      .select('use_count')
      .eq('household_id', this.householdId)
      .eq('id', entry.mealId)
      .eq('deleted', false)
      .maybeSingle()

    if (error) {
      throw error
    }
    if (!data) {
      return
    }

    assertOnline()
    const { data: updated, error: updateError } = await getSupabaseClient()
      .from('meals')
      .update({
        last_used_at: entry.date,
        use_count:
          data.use_count +
          Number(!previous || previous.mealId !== entry.mealId),
      })
      .eq('household_id', this.householdId)
      .eq('id', entry.mealId)
      .eq('deleted', false)
      .select('id')

    if (updateError) {
      throw updateError
    }
    if (Array.isArray(updated) && updated.length > 0) {
      changeBus.emit('meals')
    }
  }
}
