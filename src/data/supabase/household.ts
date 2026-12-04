import { getSupabaseClient } from './client'
import { normalizeJoinCode } from '../../lib/joinCode'
import { assertOnline } from './offline'

export interface Household {
  id: string
  name: string
  joinCode: string
  settings: {
    weekStartsOn: 0 | 1
    locale: string
  }
}

interface HouseholdSettingsRow {
  week_starts_on: number
  locale: string
}

interface HouseholdDetailsRow {
  id: string
  name: string
  join_code: string
  household_settings: HouseholdSettingsRow | HouseholdSettingsRow[] | null
}

interface HouseholdMemberRow {
  household_id: string
  households: HouseholdDetailsRow | null
}

function getSettings(
  settings: HouseholdDetailsRow['household_settings'],
): { weekStartsOn: 0 | 1; locale: string } {
  const setting = Array.isArray(settings) ? settings[0] : settings
  return {
    weekStartsOn: setting?.week_starts_on === 0 ? 0 : 1,
    locale: setting?.locale ?? 'en',
  }
}

function toHousehold(row: HouseholdMemberRow): Household | undefined {
  const household = row.households
  if (!household) {
    return undefined
  }

  return {
    id: household.id,
    name: household.name,
    joinCode: household.join_code,
    settings: getSettings(household.household_settings),
  }
}

export async function getMyHousehold(
  userId: string,
  preferredHouseholdId?: string | null,
): Promise<Household | null> {
  const { data, error } = await getSupabaseClient()
    .from('household_members')
    .select(
      'household_id, households!inner(id, name, join_code, household_settings(week_starts_on, locale))',
    )
    .eq('user_id', userId)
    .order('joined_at', { ascending: true })

  if (error) {
    throw error
  }

  const rows = data as unknown as HouseholdMemberRow[]
  const households = rows
    .map(toHousehold)
    .filter((household): household is Household => household !== undefined)
  return (
    households.find((household) => household.id === preferredHouseholdId) ??
    households[0] ??
    null
  )
}

export async function createHousehold(
  name: string,
): Promise<{ id: string; joinCode: string }> {
  assertOnline()
  const { data, error } = await getSupabaseClient().rpc('create_household', {
    p_name: name.trim() || 'Our household',
  })

  if (error) {
    throw error
  }

  const created = data?.[0]
  if (!created?.out_household_id || !created.out_join_code) {
    throw new Error('The server did not return the new household details.')
  }

  return {
    id: created.out_household_id,
    joinCode: created.out_join_code,
  }
}

export async function joinHousehold(code: string): Promise<string> {
  assertOnline()
  const { data, error } = await getSupabaseClient().rpc('join_household', {
    p_code: normalizeJoinCode(code),
  })

  if (error) {
    throw error
  }
  if (typeof data !== 'string' || !data) {
    throw new Error('The server did not return the joined household.')
  }

  return data
}

export async function rotateJoinCode(householdId: string): Promise<string> {
  assertOnline()
  const { data, error } = await getSupabaseClient().rpc('rotate_join_code', {
    p_household: householdId,
  })

  if (error) {
    throw error
  }
  if (typeof data !== 'string' || !data) {
    throw new Error('The server did not return a new join code.')
  }

  return data
}

export async function leaveHousehold(householdId: string): Promise<void> {
  assertOnline()
  const { error } = await getSupabaseClient().rpc('leave_household', {
    p_household: householdId,
  })

  if (error) {
    throw error
  }
}

export function householdErrorMessage(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' &&
          error !== null &&
          'message' in error &&
          typeof error.message === 'string'
        ? error.message
        : ''

  if (message.includes('invalid_code')) {
    return "That code doesn't match a household."
  }
  if (message.includes('not_authenticated')) {
    return 'Your sign-in has expired. Please reload the app and try again.'
  }
  return message || 'The household request could not be completed.'
}
