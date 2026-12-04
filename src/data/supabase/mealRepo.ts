import type { MealRepository } from '../repositories'
import type { Meal } from '../../types/models'
import { changeBus } from './changeBus'
import { getSupabaseClient } from './client'
import {
  mealFromRow,
  mealToRow,
  type MealRow,
} from './mappers'
import { assertOnline } from './offline'

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  )
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`)
}

function requireRow<T>(data: unknown, description: string): T {
  if (typeof data !== 'object' || data === null) {
    throw new Error(`Supabase did not return ${description}.`)
  }
  return data as T
}

export class SupabaseMealRepository implements MealRepository {
  constructor(private readonly householdId: string) {}

  async list(): Promise<Meal[]> {
    const { data, error } = await getSupabaseClient()
      .from('meals')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('deleted', false)

    if (error) {
      throw error
    }
    if (!Array.isArray(data)) {
      throw new Error('Supabase did not return the dish list.')
    }
    return (data as unknown as MealRow[]).map(mealFromRow)
  }

  async get(id: string): Promise<Meal | undefined> {
    const { data, error } = await getSupabaseClient()
      .from('meals')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('id', id)
      .eq('deleted', false)
      .maybeSingle()

    if (error) {
      throw error
    }
    return data ? mealFromRow(data as unknown as MealRow) : undefined
  }

  async upsert(meal: Meal): Promise<Meal> {
    assertOnline()
    const { data, error } = await getSupabaseClient()
      .from('meals')
      .upsert(mealToRow(meal, this.householdId), { onConflict: 'id' })
      .select('*')
      .single()

    if (error) {
      if (isUniqueViolation(error)) {
        const existing = await this.findByName(meal.name)
        if (existing) {
          return existing
        }
      }
      throw error
    }

    changeBus.emit('meals')
    return mealFromRow(requireRow<MealRow>(data, 'the saved dish'))
  }

  async remove(id: string): Promise<void> {
    assertOnline()
    const { data, error } = await getSupabaseClient()
      .from('meals')
      .update({ deleted: true })
      .eq('household_id', this.householdId)
      .eq('id', id)
      .eq('deleted', false)
      .select('id')

    if (error) {
      throw error
    }
    if (Array.isArray(data) && data.length > 0) {
      changeBus.emit('meals')
    }
  }

  async findByName(name: string): Promise<Meal | undefined> {
    const { data, error } = await getSupabaseClient()
      .from('meals')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('deleted', false)
      .ilike('name', escapeIlike(name))
      .limit(1)
      .maybeSingle()

    if (error) {
      throw error
    }
    return data ? mealFromRow(data as unknown as MealRow) : undefined
  }
}
