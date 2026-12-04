import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { MealPlannerDatabase } from './data/dexie/db'

describe('IndexedDB test setup', () => {
  it('stores and reads a record through Dexie', async () => {
    const database = new MealPlannerDatabase(
      `meal-planner-test-${crypto.randomUUID()}`,
    )

    try {
      await database.cache.put({
        key: 'meals:test',
        value: [{ id: 'meal-1', name: 'Pasta' }],
        savedAt: '2026-01-01T00:00:00.000Z',
      })

      await expect(database.cache.get('meals:test')).resolves.toEqual({
        key: 'meals:test',
        value: [{ id: 'meal-1', name: 'Pasta' }],
        savedAt: '2026-01-01T00:00:00.000Z',
      })
    } finally {
      await database.delete()
    }
  })
})
