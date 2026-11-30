import type { MealRepository } from '../repositories'
import { db, type MealPlannerDatabase } from './db'
import { asSoftDeleted, withRecordMetadata } from './recordUtils'
import type { Meal } from '../../types/models'

export class DexieMealRepository implements MealRepository {
  constructor(private readonly database: MealPlannerDatabase = db) {}

  list(): Promise<Meal[]> {
    return this.database.meals.filter((meal) => !meal.deleted).toArray()
  }

  async get(id: string): Promise<Meal | undefined> {
    const meal = await this.database.meals.get(id)
    return meal && !meal.deleted ? meal : undefined
  }

  async upsert(meal: Meal): Promise<void> {
    await this.database.transaction('rw', this.database.meals, async () => {
      const previous = await this.database.meals.get(meal.id)
      const normalizedName = meal.name.toLowerCase()
      const duplicate = await this.database.meals
        .filter(
          (candidate) =>
            !candidate.deleted &&
            candidate.id !== meal.id &&
            candidate.name.toLowerCase() === normalizedName,
        )
        .first()

      if (duplicate) {
        throw new Error(`A meal named "${meal.name}" already exists.`)
      }

      await this.database.meals.put(withRecordMetadata(meal, previous))
    })
  }

  async remove(id: string): Promise<void> {
    await this.database.transaction('rw', this.database.meals, async () => {
      const meal = await this.database.meals.get(id)
      if (meal) {
        await this.database.meals.put(asSoftDeleted(meal))
      }
    })
  }

  findByName(name: string): Promise<Meal | undefined> {
    const normalizedName = name.toLowerCase()
    return this.database.meals
      .filter(
        (meal) =>
          !meal.deleted && meal.name.toLowerCase() === normalizedName,
      )
      .first()
  }
}
