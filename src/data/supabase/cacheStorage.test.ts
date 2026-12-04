import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { MealPlannerDatabase } from '../dexie/db'

describe('Dexie cache storage', () => {
  it('stores and reads cache records without old domain tables', async () => {
    const database = new MealPlannerDatabase(
      `meal-planner-test-${crypto.randomUUID()}`,
    )

    try {
      expect(database.tables.map((table) => table.name)).toEqual(['cache'])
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
