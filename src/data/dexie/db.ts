import Dexie, { type Table } from 'dexie'

export interface CacheRecord {
  key: string
  value: unknown
  savedAt: string
}

export class MealPlannerDatabase extends Dexie {
  cache!: Table<CacheRecord, string>

  constructor(databaseName = 'family-meal-planner') {
    super(databaseName)

    this.version(1).stores({
      meals: 'id, name, favorite, deleted, lastUsedAt',
      pantry: 'id, name, category, status, needsToBuy, deleted',
      planEntries: 'id, [weekStart+plan], [date+plan+slot], deleted',
      settings: 'id',
    })
    this.version(2).stores({
      meals: null,
      pantry: null,
      planEntries: null,
      settings: null,
      cache: 'key',
    })
  }
}

export const db = new MealPlannerDatabase()
