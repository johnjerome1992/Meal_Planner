import type { SettingsRepository } from '../repositories'
import type { AppSettings } from '../../types/models'
import { db, type MealPlannerDatabase } from './db'

const defaultSettings: AppSettings = {
  id: 'settings',
  weekStartsOn: 1,
  locale: 'en',
  lastActivePlan: 'adults',
}

export class DexieSettingsRepository implements SettingsRepository {
  constructor(private readonly database: MealPlannerDatabase = db) {}

  async get(): Promise<AppSettings> {
    return (await this.database.settings.get('settings')) ?? { ...defaultSettings }
  }

  async update(patch: Partial<AppSettings>): Promise<void> {
    await this.database.transaction('rw', this.database.settings, async () => {
      const current =
        (await this.database.settings.get('settings')) ?? defaultSettings
      await this.database.settings.put({
        ...current,
        ...patch,
        id: 'settings',
      })
    })
  }
}
