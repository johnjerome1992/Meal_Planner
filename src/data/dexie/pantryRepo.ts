import type { PantryRepository } from '../repositories'
import type { PantryItem } from '../../types/models'
import { db, type MealPlannerDatabase } from './db'
import { asSoftDeleted, withRecordMetadata } from './recordUtils'

export class DexiePantryRepository implements PantryRepository {
  constructor(private readonly database: MealPlannerDatabase = db) {}

  list(): Promise<PantryItem[]> {
    return this.database.pantry.filter((item) => !item.deleted).toArray()
  }

  async upsert(item: PantryItem): Promise<void> {
    await this.database.transaction('rw', this.database.pantry, async () => {
      const previous = await this.database.pantry.get(item.id)
      const normalizedName = item.name.toLowerCase()
      const duplicate = await this.database.pantry
        .filter(
          (candidate) =>
            !candidate.deleted &&
            candidate.id !== item.id &&
            candidate.name.toLowerCase() === normalizedName,
        )
        .first()

      if (duplicate) {
        throw new Error(`A pantry item named "${item.name}" already exists.`)
      }

      await this.database.pantry.put(withRecordMetadata(item, previous))
    })
  }

  async remove(id: string): Promise<void> {
    await this.database.transaction('rw', this.database.pantry, async () => {
      const item = await this.database.pantry.get(id)
      if (item) {
        await this.database.pantry.put(asSoftDeleted(item))
      }
    })
  }
}
