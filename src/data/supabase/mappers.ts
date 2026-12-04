import type {
  AppSettings,
  Meal,
  MealSlot,
  PantryItem,
  PlanEntry,
  PlanType,
  StockStatus,
} from '../../types/models'

export interface MealRow {
  id: string
  household_id: string
  name: string
  notes: string | null
  category: string | null
  suitable_for: string[]
  favorite: boolean
  ingredient_ids: string[]
  last_used_at: string | null
  use_count: number
  created_at: string
  updated_at: string
  deleted: boolean
}

export type MealWriteRow = Omit<MealRow, 'updated_at'>

export interface PantryItemRow {
  id: string
  household_id: string
  name: string
  category: string
  status: string
  needs_to_buy: boolean
  quantity_note: string | null
  bought: boolean
  created_at: string
  updated_at: string
  deleted: boolean
}

export type PantryItemWriteRow = Omit<PantryItemRow, 'updated_at'>

export interface PlanEntryRow {
  id: string
  household_id: string
  week_start: string
  entry_date: string
  plan: string
  slot: string
  meal_id: string | null
  title: string
  details: string | null
  sort_order: number
  created_at: string
  updated_at: string
  deleted: boolean
}

export type PlanEntryWriteRow = Omit<PlanEntryRow, 'updated_at'>

export interface HouseholdSettingsRow {
  household_id: string
  week_starts_on: number
  locale: string
  updated_at: string
}

export type HouseholdSettingsWriteRow = Pick<
  HouseholdSettingsRow,
  'household_id' | 'week_starts_on' | 'locale'
>

const mealSlots: MealSlot[] = ['breakfast', 'lunch', 'snack', 'dinner']

function isMealSlot(value: string): value is MealSlot {
  return mealSlots.some((slot) => slot === value)
}

function isPlanType(value: string): value is PlanType {
  return value === 'adults' || value === 'daughter'
}

function toPlanTypes(values: string[]): PlanType[] {
  return values.map((value) => {
    if (!isPlanType(value)) {
      throw new Error(`Unknown plan type received from Supabase: ${value}`)
    }
    return value
  })
}

function toStockStatus(value: string): StockStatus {
  if (value === 'in_stock' || value === 'low' || value === 'out') {
    return value
  }
  throw new Error(`Unknown pantry status received from Supabase: ${value}`)
}

function toPlanType(value: string): PlanType {
  if (isPlanType(value)) {
    return value
  }
  throw new Error(`Unknown plan type received from Supabase: ${value}`)
}

function toMealSlot(value: string): MealSlot {
  if (isMealSlot(value)) {
    return value
  }
  throw new Error(`Unknown meal slot received from Supabase: ${value}`)
}

function toMealCategory(value: string | null): Meal['category'] {
  if (value === null) {
    return undefined
  }
  if (value === 'any') {
    return value
  }
  if (isMealSlot(value)) {
    return value
  }
  throw new Error(`Unknown dish category received from Supabase: ${value}`)
}

export function mealFromRow(row: MealRow): Meal {
  return {
    id: row.id,
    name: row.name,
    notes: row.notes ?? undefined,
    category: toMealCategory(row.category),
    suitableFor: toPlanTypes(row.suitable_for),
    favorite: row.favorite,
    ingredientIds: [...row.ingredient_ids],
    lastUsedAt: row.last_used_at ?? undefined,
    useCount: row.use_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted: row.deleted,
  }
}

export function mealToRow(meal: Meal, householdId: string): MealWriteRow {
  return {
    id: meal.id,
    household_id: householdId,
    name: meal.name,
    notes: meal.notes ?? null,
    category: meal.category ?? null,
    suitable_for: [...meal.suitableFor],
    favorite: meal.favorite,
    ingredient_ids: [...meal.ingredientIds],
    last_used_at: meal.lastUsedAt ?? null,
    use_count: meal.useCount,
    created_at: meal.createdAt,
    deleted: meal.deleted,
  }
}

export function pantryItemFromRow(row: PantryItemRow): PantryItem {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    status: toStockStatus(row.status),
    needsToBuy: row.needs_to_buy,
    quantityNote: row.quantity_note ?? undefined,
    bought: row.bought,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted: row.deleted,
  }
}

export function pantryItemToRow(
  item: PantryItem,
  householdId: string,
): PantryItemWriteRow {
  return {
    id: item.id,
    household_id: householdId,
    name: item.name,
    category: item.category,
    status: item.status,
    needs_to_buy: item.needsToBuy,
    quantity_note: item.quantityNote ?? null,
    bought: item.bought,
    created_at: item.createdAt,
    deleted: item.deleted,
  }
}

export function planEntryFromRow(row: PlanEntryRow): PlanEntry {
  return {
    id: row.id,
    weekStart: row.week_start,
    date: row.entry_date,
    plan: toPlanType(row.plan),
    slot: toMealSlot(row.slot),
    mealId: row.meal_id ?? undefined,
    title: row.title,
    details: row.details ?? undefined,
    order: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted: row.deleted,
  }
}

export function planEntryToRow(
  entry: PlanEntry,
  householdId: string,
): PlanEntryWriteRow {
  return {
    id: entry.id,
    household_id: householdId,
    week_start: entry.weekStart,
    entry_date: entry.date,
    plan: entry.plan,
    slot: entry.slot,
    meal_id: entry.mealId ?? null,
    title: entry.title,
    details: entry.details ?? null,
    sort_order: entry.order,
    created_at: entry.createdAt,
    deleted: entry.deleted,
  }
}

export function settingsFromRow(
  row: HouseholdSettingsRow,
  lastActivePlan: PlanType,
): AppSettings {
  if (row.week_starts_on !== 0 && row.week_starts_on !== 1) {
    throw new Error('Unknown week-start value received from Supabase.')
  }
  return {
    id: 'settings',
    weekStartsOn: row.week_starts_on,
    locale: row.locale,
    lastActivePlan,
  }
}

export function settingsToRow(
  settings: Pick<AppSettings, 'weekStartsOn' | 'locale'>,
  householdId: string,
): HouseholdSettingsWriteRow {
  return {
    household_id: householdId,
    week_starts_on: settings.weekStartsOn,
    locale: settings.locale,
  }
}
