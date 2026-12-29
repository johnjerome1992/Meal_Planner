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
import { createId as createRecordId } from '../lib/id'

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

type BackupRecords = Pick<
  MealPlannerBackup['data'],
  'meals' | 'pantry' | 'planEntries'
>

type ExistingRecords = BackupRecords

interface PreparedRecord<T> {
  sourceId: string
  source: T
  record: T
}

interface PreparedPlanEntry {
  source: PlanEntry
  record: PlanEntry
}

export interface PreparedBackupImport {
  pantry: PreparedRecord<PantryItem>[]
  meals: PreparedRecord<Meal>[]
  planEntries: PreparedPlanEntry[]
  pantryIds: Map<string, string>
  mealIds: Map<string, string>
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

function assignImportId(
  sourceId: string,
  usedIds: Set<string>,
  createId: () => string,
): string {
  if (!usedIds.has(sourceId)) {
    usedIds.add(sourceId)
    return sourceId
  }

  let newId = createId()
  while (usedIds.has(newId)) {
    newId = createId()
  }
  usedIds.add(newId)
  return newId
}

function planEntryKey(entry: PlanEntry): string {
  return JSON.stringify([entry.date, entry.plan, entry.slot, entry.title])
}

export function prepareBackupImport(
  backup: BackupRecords,
  current: ExistingRecords,
  mode: ImportMode,
  createId: () => string = createRecordId,
): PreparedBackupImport {
  const currentPantry = current.pantry.filter((item) => !item.deleted)
  const currentMeals = current.meals.filter((meal) => !meal.deleted)
  const currentEntries = current.planEntries.filter((entry) => !entry.deleted)
  const pantryIds = new Map<string, string>()
  const mealIds = new Map<string, string>()
  const pantryByName = new Map<string, PantryItem>()
  const mealsByName = new Map<string, Meal>()
  const usedPantryIds = new Set(current.pantry.map((item) => item.id))
  const usedMealIds = new Set(current.meals.map((meal) => meal.id))
  const usedEntryIds = new Set(current.planEntries.map((entry) => entry.id))
  const pantryToImport: PreparedRecord<PantryItem>[] = []
  const mealsToImport: PreparedRecord<Meal>[] = []
  const entriesToImport: PreparedPlanEntry[] = []

  if (mode === 'merge') {
    for (const item of currentPantry) {
      pantryByName.set(item.name.toLowerCase(), item)
      pantryIds.set(item.id, item.id)
    }
    for (const meal of currentMeals) {
      mealsByName.set(meal.name.toLowerCase(), meal)
      mealIds.set(meal.id, meal.id)
    }
  }

  for (const source of backup.pantry.filter((item) => !item.deleted)) {
    const existing = pantryByName.get(source.name.toLowerCase())
    if (existing) {
      pantryIds.set(source.id, existing.id)
      continue
    }

    const id = assignImportId(source.id, usedPantryIds, createId)
    const record = { ...source, id, deleted: false }
    pantryIds.set(source.id, id)
    pantryByName.set(record.name.toLowerCase(), record)
    pantryToImport.push({ sourceId: source.id, source, record })
  }

  for (const source of backup.meals.filter((meal) => !meal.deleted)) {
    const existing = mealsByName.get(source.name.toLowerCase())
    if (existing) {
      mealIds.set(source.id, existing.id)
      continue
    }

    const id = assignImportId(source.id, usedMealIds, createId)
    const ingredientIds = source.ingredientIds.flatMap((pantryId) => {
      const mappedId = pantryIds.get(pantryId)
      return mappedId ? [mappedId] : []
    })
    const record = { ...source, id, ingredientIds, deleted: false }
    mealIds.set(source.id, id)
    mealsByName.set(record.name.toLowerCase(), record)
    mealsToImport.push({ sourceId: source.id, source, record })
  }

  const existingEntryKeys = new Set(
    mode === 'merge' ? currentEntries.map(planEntryKey) : [],
  )
  for (const source of backup.planEntries.filter((entry) => !entry.deleted)) {
    const key = planEntryKey(source)
    if (existingEntryKeys.has(key)) {
      continue
    }

    existingEntryKeys.add(key)
    const id = assignImportId(source.id, usedEntryIds, createId)
    const record = {
      ...source,
      id,
      mealId: source.mealId ? mealIds.get(source.mealId) : undefined,
      deleted: false,
    }
    entriesToImport.push({ source, record })
  }

  return {
    pantry: pantryToImport,
    meals: mealsToImport,
    planEntries: entriesToImport,
    pantryIds,
    mealIds,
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
    data: {
      meals: meals.filter((meal) => !meal.deleted),
      pantry: pantry
        .filter((item) => !item.deleted)
        .map((item) => ({ ...item, bought: item.bought ?? false })),
      planEntries: planEntries.filter((entry) => !entry.deleted),
      settings,
    },
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === '23505'
  )
}

async function upsertMealWithCollisionRetry(
  repositories: Repositories,
  meal: Meal,
  createId: () => string,
): Promise<Meal> {
  try {
    return (await repositories.meals.upsert(meal)) ?? meal
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error
    }
    const replacement = { ...meal, id: createId() }
    return (await repositories.meals.upsert(replacement)) ?? replacement
  }
}

async function upsertPantryWithCollisionRetry(
  repositories: Repositories,
  item: PantryItem,
  createId: () => string,
): Promise<PantryItem> {
  try {
    return (await repositories.pantry.upsert(item)) ?? item
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error
    }
    const replacement = { ...item, id: createId() }
    return (await repositories.pantry.upsert(replacement)) ?? replacement
  }
}

async function upsertPlanEntryWithCollisionRetry(
  repositories: Repositories,
  entry: PlanEntry,
  createId: () => string,
): Promise<void> {
  try {
    await repositories.plans.upsertEntry(entry)
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error
    }
    await repositories.plans.upsertEntry({ ...entry, id: createId() })
  }
}

export async function importBackup(
  contents: string,
  mode: ImportMode,
  repositories: Repositories,
): Promise<AppSettings> {
  const backup = parseBackup(contents)
  assertOnline()

  const [currentMeals, currentPantry, currentEntries] = await Promise.all([
    repositories.meals.list(),
    repositories.pantry.list(),
    repositories.plans.listAll(),
  ])
  const createId = createRecordId
  const prepared = prepareBackupImport(
    backup.data,
    {
      meals: currentMeals,
      pantry: currentPantry,
      planEntries: currentEntries,
    },
    mode,
    createId,
  )

  if (mode === 'replace') {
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

  for (const { sourceId, record } of prepared.pantry) {
    const savedItem = await upsertPantryWithCollisionRetry(
      repositories,
      record,
      createId,
    )
    prepared.pantryIds.set(sourceId, savedItem.id)
  }

  for (const { sourceId, source, record } of prepared.meals) {
    const savedMeal = await upsertMealWithCollisionRetry(
      repositories,
      {
        ...record,
        ingredientIds: source.ingredientIds.flatMap((pantryId) => {
          const mappedId = prepared.pantryIds.get(pantryId)
          return mappedId ? [mappedId] : []
        }),
      },
      createId,
    )
    prepared.mealIds.set(sourceId, savedMeal.id)
  }

  for (const { source, record } of prepared.planEntries) {
    await upsertPlanEntryWithCollisionRetry(
      repositories,
      {
        ...record,
        mealId: source.mealId
          ? prepared.mealIds.get(source.mealId)
          : undefined,
      },
      createId,
    )
  }

  await repositories.settings.update({
    weekStartsOn: backup.data.settings.weekStartsOn,
    locale: backup.data.settings.locale,
    lastActivePlan: backup.data.settings.lastActivePlan,
  })

  return backup.data.settings
}
