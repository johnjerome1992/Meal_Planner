import type { PantryRepository } from '../repositories'
import type { PantryItem } from '../../types/models'
import { normalizePantryItem } from '../../lib/pantryItem'
import { changeBus } from './changeBus'
import { getSupabaseClient } from './client'
import {
  pantryItemFromRow,
  pantryItemToRow,
  type PantryItemRow,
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

export class SupabasePantryRepository implements PantryRepository {
  constructor(private readonly householdId: string) {}

  async list(): Promise<PantryItem[]> {
    const { data, error } = await getSupabaseClient()
      .from('pantry_items')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('deleted', false)

    if (error) {
      throw error
    }
    if (!Array.isArray(data)) {
      throw new Error('Supabase did not return the pantry list.')
    }
    return (data as unknown as PantryItemRow[]).map(pantryItemFromRow)
  }

  async upsert(item: PantryItem): Promise<PantryItem> {
    assertOnline()
    const savedItem = normalizePantryItem(item)
    const { data, error } = await getSupabaseClient()
      .from('pantry_items')
      .upsert(pantryItemToRow(savedItem, this.householdId), {
        onConflict: 'id',
      })
      .select('*')
      .single()

    if (error) {
      if (isUniqueViolation(error)) {
        const existing = await this.findByName(item.name)
        if (existing) {
          return existing
        }
      }
      throw error
    }
    if (typeof data !== 'object' || data === null) {
      throw new Error('Supabase did not return the saved pantry item.')
    }

    changeBus.emit('pantry_items')
    return pantryItemFromRow(data as unknown as PantryItemRow)
  }

  async remove(id: string): Promise<void> {
    assertOnline()
    const { data, error } = await getSupabaseClient()
      .from('pantry_items')
      .update({ deleted: true })
      .eq('household_id', this.householdId)
      .eq('id', id)
      .eq('deleted', false)
      .select('id')

    if (error) {
      throw error
    }
    if (Array.isArray(data) && data.length > 0) {
      changeBus.emit('pantry_items')
    }
  }

  private async findByName(name: string): Promise<PantryItem | undefined> {
    const { data, error } = await getSupabaseClient()
      .from('pantry_items')
      .select('*')
      .eq('household_id', this.householdId)
      .eq('deleted', false)
      .ilike('name', escapeIlike(name))
      .limit(1)
      .maybeSingle()

    if (error) {
      throw error
    }
    return data
      ? pantryItemFromRow(data as unknown as PantryItemRow)
      : undefined
  }
}
