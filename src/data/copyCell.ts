import type { CellDishDraft, MealSlot, PlanType } from '../types/models'
import type { PlanRepository } from './repositories'
import { assertOnline } from './supabase/offline'

export async function copyCellToPlan(
  plans: PlanRepository,
  date: string,
  targetPlan: PlanType,
  slot: MealSlot,
  drafts: CellDishDraft[],
  confirmReplace: () => boolean,
): Promise<boolean> {
  if (drafts.length === 0) {
    return false
  }

  assertOnline()
  const existingEntries = await plans.listCell(date, targetPlan, slot)
  if (existingEntries.length > 0 && !confirmReplace()) {
    return false
  }

  await plans.saveCell(
    date,
    targetPlan,
    slot,
    drafts.map(({ title, details, mealId }) => ({ title, details, mealId })),
    existingEntries.map((entry) => entry.id),
  )
  return true
}
