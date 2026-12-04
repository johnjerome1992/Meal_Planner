import type {
  AppSettings,
  CellDishDraft,
  Meal,
  MealSlot,
  PantryItem,
  PlanEntry,
  PlanType,
} from '../types/models'

export interface MealRepository {
  list(): Promise<Meal[]>
  get(id: string): Promise<Meal | undefined>
  upsert(meal: Meal): Promise<Meal | void>
  remove(id: string): Promise<void>
  findByName(name: string): Promise<Meal | undefined>
}

export interface PantryRepository {
  list(): Promise<PantryItem[]>
  upsert(item: PantryItem): Promise<PantryItem | void>
  remove(id: string): Promise<void>
}

export interface PlanRepository {
  listAll(): Promise<PlanEntry[]>
  getWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]>
  listCell(date: string, plan: PlanType, slot: MealSlot): Promise<PlanEntry[]>
  upsertEntry(entry: PlanEntry): Promise<void>
  saveCell(
    date: string,
    plan: PlanType,
    slot: MealSlot,
    drafts: CellDishDraft[],
    knownIds: string[],
  ): Promise<{ created: PlanEntry[]; deletedIds: string[] }>
  restoreEntries(ids: string[]): Promise<void>
  removeEntry(id: string): Promise<void>
  clearWeek(weekStart: string, plan: PlanType): Promise<PlanEntry[]>
  copyWeek(
    fromWeekStart: string,
    toWeekStart: string,
    plan: PlanType,
    mode: 'replace' | 'fill_empty',
  ): Promise<void>
}

export interface SettingsRepository {
  get(): Promise<AppSettings>
  update(patch: Partial<AppSettings>): Promise<void>
}

export interface Repositories {
  meals: MealRepository
  pantry: PantryRepository
  plans: PlanRepository
  settings: SettingsRepository
}
