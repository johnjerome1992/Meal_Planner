import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'

describe('IndexedDB test setup', () => {
  it('stores and reads a record through Dexie', async () => {
    const database = new Dexie(`meal-planner-test-${crypto.randomUUID()}`)
    database.version(1).stores({ meals: 'id' })

    try {
      await database.table('meals').put({ id: 'meal-1', name: 'Pasta' })

      await expect(database.table('meals').get('meal-1')).resolves.toEqual({
        id: 'meal-1',
        name: 'Pasta',
      })
    } finally {
      await database.delete()
    }
  })
})
