// NOTE: "Meal" in code = "Dish" in the UI.
export type PlanType = 'adults' | 'daughter'
export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner'
export type StockStatus = 'in_stock' | 'low' | 'out'

export interface BaseRecord {
  id: string
  createdAt: string
  updatedAt: string
  deleted: boolean
}

export interface Meal extends BaseRecord {
  name: string
  notes?: string
  category?: MealSlot | 'any'
  suitableFor: PlanType[]
  favorite: boolean
  ingredientIds: string[]
  lastUsedAt?: string
  useCount: number
}

export interface PantryItem extends BaseRecord {
  name: string
  category: string
  status: StockStatus
  needsToBuy: boolean
  bought: boolean
  quantityNote?: string
}

export interface PlanEntry extends BaseRecord {
  weekStart: string
  date: string
  plan: PlanType
  slot: MealSlot
  mealId?: string
  title: string
  details?: string
  order: number
}

export interface CellDishDraft {
  id?: string
  title: string
  details?: string
  mealId?: string
}

export interface AppSettings {
  id: 'settings'
  weekStartsOn: 0 | 1
  locale: string
  lastActivePlan: PlanType
}
