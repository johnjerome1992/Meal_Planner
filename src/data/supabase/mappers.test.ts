import { describe, expect, it } from 'vitest'
import type {
  HouseholdSettingsRow,
  MealRow,
  PantryItemRow,
  PlanEntryRow,
} from './mappers'
import {
  mealFromRow,
  mealToRow,
  pantryItemFromRow,
  pantryItemToRow,
  planEntryFromRow,
  planEntryToRow,
  settingsFromRow,
  settingsToRow,
} from './mappers'

describe('Supabase row mappers', () => {
  it('maps meals in both directions without writing server timestamps', () => {
    const row: MealRow = {
      id: 'meal-1',
      household_id: 'household-1',
      name: 'Soup',
      notes: null,
      category: 'dinner',
      suitable_for: ['adults', 'daughter'],
      favorite: true,
      ingredient_ids: ['ingredient-1'],
      last_used_at: '2026-03-04',
      use_count: 2,
      created_at: 'created',
      updated_at: 'server-updated',
      deleted: false,
    }

    expect(mealFromRow(row)).toMatchObject({
      id: row.id,
      name: row.name,
      category: 'dinner',
      suitableFor: ['adults', 'daughter'],
      ingredientIds: ['ingredient-1'],
      lastUsedAt: '2026-03-04',
    })
    const { updated_at: _mealUpdatedAt, ...mealWriteRow } = row
    expect(mealToRow(mealFromRow(row), 'household-1')).toEqual(mealWriteRow)
  })

  it('maps pantry bought, nullable quantity notes, and soft-delete fields', () => {
    const row: PantryItemRow = {
      id: 'pantry-1',
      household_id: 'household-1',
      name: 'Milk',
      category: 'Dairy',
      status: 'low',
      needs_to_buy: true,
      quantity_note: null,
      bought: true,
      created_at: 'created',
      updated_at: 'server-updated',
      deleted: false,
    }
    const item = pantryItemFromRow(row)

    expect(item).toMatchObject({
      bought: true,
      needsToBuy: true,
      quantityNote: undefined,
    })
    const { updated_at: _pantryUpdatedAt, ...pantryWriteRow } = row
    expect(pantryItemToRow(item, 'household-1')).toEqual(pantryWriteRow)
  })

  it('maps plan entry column names and nullable fields both ways', () => {
    const row: PlanEntryRow = {
      id: 'entry-1',
      household_id: 'household-1',
      week_start: '2026-03-02',
      entry_date: '2026-03-04',
      plan: 'daughter',
      slot: 'lunch',
      meal_id: null,
      title: 'Pasta',
      details: null,
      sort_order: 2,
      created_at: 'created',
      updated_at: 'server-updated',
      deleted: false,
    }
    const entry = planEntryFromRow(row)

    expect(entry).toMatchObject({
      weekStart: row.week_start,
      date: row.entry_date,
      plan: row.plan,
      slot: row.slot,
      mealId: undefined,
      details: undefined,
      order: 2,
    })
    const { updated_at: _entryUpdatedAt, ...entryWriteRow } = row
    expect(planEntryToRow(entry, 'household-1')).toEqual(entryWriteRow)
  })

  it('combines household settings with the device plan preference', () => {
    const row: HouseholdSettingsRow = {
      household_id: 'household-1',
      week_starts_on: 0,
      locale: 'en-GB',
      updated_at: 'server-updated',
    }

    expect(settingsFromRow(row, 'daughter')).toEqual({
      id: 'settings',
      weekStartsOn: 0,
      locale: 'en-GB',
      lastActivePlan: 'daughter',
    })
    expect(
      settingsToRow({ weekStartsOn: 0, locale: 'en-GB' }, 'household-1'),
    ).toEqual({
      household_id: 'household-1',
      week_starts_on: 0,
      locale: 'en-GB',
    })
  })
})
