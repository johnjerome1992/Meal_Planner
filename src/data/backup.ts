import type {
  AppSettings,
  Meal,
  MealSlot,
  PantryItem,
  PlanEntry,
  PlanType,
  StockStatus,
} from '../types/models'
import type { Repositories } from './repositories'
import { assertOnline } from './supabase/offline'

const backupFormat = 'family-meal-planner'
const schemaVersion = 1
export type ImportMode = 'replace' | 'merge'

export interface MealPlannerBackup {
  format: typeof backupFormat
  schemaVersion: typeof schemaVersion
  exportedAt: string
  data: {
    meals: Meal[]
    pantry: PantryItem[]
    planEntries: PlanEntry[]
    settings: AppSettings
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || isString(value)
}

function isPlanType(value: unknown): value is PlanType {
  return value === 'adults' || value === 'daughter'
}

function isMealSlot(value: unknown): value is MealSlot {
  return (
    value === 'breakfast' ||
    value === 'lunch' ||
    value === 'snack' ||
    value === 'dinner'
  )
}

function isStockStatus(value: unknown): value is StockStatus {
  return value === 'in_stock' || value === 'low' || value === 'out'
}

function isArrayOf<T>(
  value: unknown,
  predicate: (item: unknown) => item is T,
): value is T[] {
  return Array.isArray(value) && value.every(predicate)
}

function isBaseRecord(value: Record<string, unknown>): boolean {
  return (
    isString(value.id) &&
    isString(value.createdAt) &&
    isString(value.updatedAt) &&
    typeof value.deleted === 'boolean'
  )
}

function isMeal(value: unknown): value is Meal {
  if (!isRecord(value) || !isBaseRecord(value)) {
    return false
  }

  return (
    isString(value.name) &&
    isOptionalString(value.notes) &&
    (value.category === undefined ||
      value.category === 'any' ||
      isMealSlot(value.category)) &&
    isArrayOf(value.suitableFor, isPlanType) &&
    typeof value.favorite === 'boolean' &&
    isArrayOf(value.ingredientIds, isString) &&
    isOptionalString(value.lastUsedAt) &&
    typeof value.useCount === 'number' &&
    Number.isFinite(value.useCount)
  )
}

function isPantryItem(value: unknown): value is PantryItem {
  if (!isRecord(value) || !isBaseRecord(value)) {
    return false
  }

  return (
    isString(value.name) &&
    isString(value.category) &&
    isStockStatus(value.status) &&
    typeof value.needsToBuy === 'boolean' &&
    (value.bought === undefined || typeof value.bought === 'boolean') &&
    isOptionalString(value.quantityNote)
  )
}

function isLocalDate(value: unknown): value is string {
  return isString(value) && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isPlanEntry(value: unknown): value is PlanEntry {
  if (!isRecord(value) || !isBaseRecord(value)) {
    return false
  }

  return (
    isLocalDate(value.weekStart) &&
    isLocalDate(value.date) &&
    isPlanType(value.plan) &&
    isMealSlot(value.slot) &&
    isOptionalString(value.mealId) &&
    isString(value.title) &&
    isOptionalString(value.details) &&
    typeof value.order === 'number' &&
    Number.isInteger(value.order) &&
    value.order >= 0
  )
}

function isAppSettings(value: unknown): value is AppSettings {
  return (
    isRecord(value) &&
    value.id === 'settings' &&
    (value.weekStartsOn === 0 || value.weekStartsOn === 1) &&
    isString(value.locale) &&
    isPlanType(value.lastActivePlan)
  )
}

function isMealPlannerBackup(value: unknown): value is MealPlannerBackup {
  return (
    isRecord(value) &&
    value.format === backupFormat &&
    value.schemaVersion === schemaVersion &&
    isString(value.exportedAt) &&
    isRecord(value.data) &&
    isArrayOf(value.data.meals, isMeal) &&
    isArrayOf(value.data.pantry, isPantryItem) &&
    isArrayOf(value.data.planEntries, isPlanEntry) &&
    isAppSettings(value.data.settings)
  )
}

function parseBackup(contents: string): MealPlannerBackup {
  let value: unknown
  try {
    value = JSON.parse(contents)
  } catch {
    throw new Error('The selected file is not valid JSON.')
  }

  if (!isMealPlannerBackup(value)) {
    throw new Error('The selected file is not a valid Family Meal Planner backup.')
  }

  return {
    ...value,
    data: {
      ...value.data,
      pantry: value.data.pantry.map((item) => ({
        ...item,
        bought: item.bought ?? false,
      })),
    },
  }
}

export async function exportBackup(
  repositories: Repositories,
): Promise<MealPlannerBackup> {
  const [meals, pantry, planEntries, settings] = await Promise.all([
    repositories.meals.list(),
    repositories.pantry.list(),
    repositories.plans.listAll(),
    repositories.settings.get(),
  ])

  return {
    format: backupFormat,
    schemaVersion,
    exportedAt: new Date().toISOString(),
    data: { meals, pantry, planEntries, settings },
  }
}

export async function importBackup(
  contents: string,
  mode: ImportMode,
  repositories: Repositories,
): Promise<AppSettings> {
  const backup = parseBackup(contents)
  assertOnline()

  if (mode === 'replace') {
    const [currentMeals, currentPantry, currentEntries] = await Promise.all([
      repositories.meals.list(),
      repositories.pantry.list(),
      repositories.plans.listAll(),
    ])
    for (const entry of currentEntries) {
      await repositories.plans.removeEntry(entry.id)
    }
    for (const meal of currentMeals) {
      await repositories.meals.remove(meal.id)
    }
    for (const item of currentPantry) {
      await repositories.pantry.remove(item.id)
    }
  }

  const pantryIds = new Map<string, string>()
  for (const item of backup.data.pantry) {
    const savedItem = await repositories.pantry.upsert(item)
    pantryIds.set(item.id, savedItem?.id ?? item.id)
  }

  const mealIds = new Map<string, string>()
  for (const meal of backup.data.meals) {
    const savedMeal = await repositories.meals.upsert({
      ...meal,
      ingredientIds: meal.ingredientIds.map(
        (id) => pantryIds.get(id) ?? id,
      ),
    })
    mealIds.set(meal.id, savedMeal?.id ?? meal.id)
  }

  for (const entry of backup.data.planEntries) {
    await repositories.plans.upsertEntry({
      ...entry,
      mealId: entry.mealId
        ? mealIds.get(entry.mealId) ?? entry.mealId
        : undefined,
    })
  }

  await repositories.settings.update({
    weekStartsOn: backup.data.settings.weekStartsOn,
    locale: backup.data.settings.locale,
    lastActivePlan: backup.data.settings.lastActivePlan,
  })

  return backup.data.settings
}
