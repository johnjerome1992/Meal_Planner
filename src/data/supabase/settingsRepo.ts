import type { AppSettings, PlanType } from '../../types/models'
import type { SettingsRepository } from '../repositories'
import { changeBus } from './changeBus'
import { getSupabaseClient } from './client'
import {
  settingsFromRow,
  settingsToRow,
  type HouseholdSettingsRow,
} from './mappers'
import { assertOnline } from './offline'

const LAST_ACTIVE_PLAN_KEY = 'meal-planner.last-active-plan'

function isPlanType(value: string | null): value is PlanType {
  return value === 'adults' || value === 'daughter'
}

function getLastActivePlan(): PlanType {
  const savedPlan = window.localStorage.getItem(LAST_ACTIVE_PLAN_KEY)
  return isPlanType(savedPlan) ? savedPlan : 'adults'
}

export class SupabaseSettingsRepository implements SettingsRepository {
  constructor(private readonly householdId: string) {}

  async get(): Promise<AppSettings> {
    const { data, error } = await getSupabaseClient()
      .from('household_settings')
      .select('household_id, week_starts_on, locale, updated_at')
      .eq('household_id', this.householdId)
      .maybeSingle()

    if (error) {
      throw error
    }
    if (!data) {
      throw new Error('Household settings could not be found.')
    }
    return settingsFromRow(
      data as unknown as HouseholdSettingsRow,
      getLastActivePlan(),
    )
  }

  async update(patch: Partial<AppSettings>): Promise<void> {
    assertOnline()
    const hasSharedChanges =
      patch.weekStartsOn !== undefined || patch.locale !== undefined

    if (hasSharedChanges) {
      const current = await this.get()
      const next = {
        weekStartsOn: patch.weekStartsOn ?? current.weekStartsOn,
        locale: patch.locale ?? current.locale,
      }
      const { data, error } = await getSupabaseClient()
        .from('household_settings')
        .update(settingsToRow(next, this.householdId))
        .eq('household_id', this.householdId)
        .select('household_id')
        .maybeSingle()

      if (error) {
        throw error
      }
      if (!data) {
        throw new Error('Household settings could not be updated.')
      }
      changeBus.emit('household_settings')
    }

    if (patch.lastActivePlan !== undefined) {
      window.localStorage.setItem(
        LAST_ACTIVE_PLAN_KEY,
        patch.lastActivePlan,
      )
      changeBus.emit('household_settings')
    }
  }
}
