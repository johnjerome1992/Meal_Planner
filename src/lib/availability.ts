import type { Meal, PantryItem } from '../types/models'

export interface MealAvailability {
  status: 'none' | 'ok' | 'warn' | 'bad'
  outItems: PantryItem[]
  lowItems: PantryItem[]
}

export function getMealAvailability(
  meal: Meal,
  pantryItems: PantryItem[],
): MealAvailability {
  const linkedItems = pantryItems.filter(
    (item) => !item.deleted && meal.ingredientIds.includes(item.id),
  )
  const outItems = linkedItems.filter((item) => item.status === 'out')
  const lowItems = linkedItems.filter((item) => item.status === 'low')

  if (linkedItems.length === 0) {
    return { status: 'none', outItems, lowItems }
  }
  if (outItems.length > 0) {
    return { status: 'bad', outItems, lowItems }
  }
  if (lowItems.length > 0) {
    return { status: 'warn', outItems, lowItems }
  }
  return { status: 'ok', outItems, lowItems }
}
