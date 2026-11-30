import Dexie, { type Table } from 'dexie'
import type { AppSettings, Meal, PantryItem, PlanEntry } from '../../types/models'

export class MealPlannerDatabase extends Dexie {
  meals!: Table<Meal, string>
  pantry!: Table<PantryItem, string>
  planEntries!: Table<PlanEntry, string>
  settings!: Table<AppSettings, string>

  constructor(databaseName = 'family-meal-planner') {
    super(databaseName)

    this.version(1).stores({
      meals: 'id, name, favorite, deleted, lastUsedAt',
      pantry: 'id, name, category, status, needsToBuy, deleted',
      planEntries: 'id, [weekStart+plan], [date+plan+slot], deleted',
      settings: 'id',
    })
  }
}

export const db = new MealPlannerDatabase()
