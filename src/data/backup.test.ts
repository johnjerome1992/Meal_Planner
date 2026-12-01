import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppSettings, Meal, PantryItem, PlanEntry } from '../types/models'
import { MealPlannerDatabase } from './dexie/db'
import { exportBackup, importBackup } from './backup'

let source: MealPlannerDatabase
let target: MealPlannerDatabase

beforeEach(async () => {
  const suffix = globalThis.crypto.randomUUID()
  source = new MealPlannerDatabase(`meal-planner-backup-source-${suffix}`)
  target = new MealPlannerDatabase(`meal-planner-backup-target-${suffix}`)
  await source.open()
  await target.open()
})

afterEach(async () => {
  await source.delete()
  await target.delete()
})

const meal: Meal = {
  id: 'meal-1',
  name: 'Pasta',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  deleted: false,
  suitableFor: ['adults'],
  favorite: true,
  ingredientIds: ['pantry-1'],
  useCount: 2,
}

const pantryItem: PantryItem = {
  id: 'pantry-1',
  name: 'Tomatoes',
  category: 'Vegetables',
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  deleted: false,
  status: 'low',
  needsToBuy: true,
}

const planEntry: PlanEntry = {
  id: 'entry-1',
  weekStart: '2026-01-05',
  date: '2026-01-05',
  plan: 'adults',
  slot: 'dinner',
  mealId: 'meal-1',
  title: 'Pasta',
  details: 'With tomato sauce',
  order: 0,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  deleted: false,
}

const settings: AppSettings = {
  id: 'settings',
  weekStartsOn: 0,
  locale: 'en',
  lastActivePlan: 'daughter',
}

describe('backup import and export', () => {
  it('exports and restores all data in replace mode', async () => {
    await source.meals.put(meal)
    await source.pantry.put(pantryItem)
    await source.planEntries.put(planEntry)
    await source.settings.put(settings)

    await target.meals.put({ ...meal, id: 'local-only', name: 'Local meal' })

    const backup = await exportBackup(source)
    const restoredSettings = await importBackup(
      JSON.stringify(backup),
      'replace',
      target,
    )

    expect(await target.meals.toArray()).toEqual([meal])
    expect(await target.pantry.toArray()).toEqual([pantryItem])
    expect(await target.planEntries.toArray()).toEqual([planEntry])
    expect(await target.settings.get('settings')).toEqual(settings)
    expect(restoredSettings).toEqual(settings)
  })

  it('merges by ID, keeping unrelated local records and applying imported conflicts', async () => {
    await source.meals.put(meal)
    await source.settings.put(settings)
    await target.meals.bulkPut([
      { ...meal, name: 'Local edit' },
      { ...meal, id: 'local-only', name: 'Local meal' },
    ])

    const backup = await exportBackup(source)
    await importBackup(JSON.stringify(backup), 'merge', target)

    expect(await target.meals.toArray()).toEqual([
      { ...meal, id: 'local-only', name: 'Local meal' },
      meal,
    ])
    expect(await target.settings.get('settings')).toEqual(settings)
  })

  it('rejects invalid input without modifying existing data', async () => {
    await target.meals.put(meal)

    await expect(importBackup('{not json', 'replace', target)).rejects.toThrow(
      'not valid JSON',
    )
    expect(await target.meals.toArray()).toEqual([meal])
  })
})
