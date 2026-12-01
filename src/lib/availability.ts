import type { Meal, PantryItem, PlanEntry } from '../types/models'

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

export function getCellAvailability(
  entries: ReadonlyArray<Pick<PlanEntry, 'mealId'>>,
  meals: Meal[],
  pantryItems: PantryItem[],
): MealAvailability {
  const dishAvailability = entries.flatMap((entry) => {
    const meal = meals.find(
      (candidate) => candidate.id === entry.mealId && !candidate.deleted,
    )
    return meal ? [getMealAvailability(meal, pantryItems)] : []
  })

  const status: MealAvailability['status'] = dishAvailability.some(
    (availability) => availability.status === 'bad',
  )
    ? 'bad'
    : dishAvailability.some((availability) => availability.status === 'warn')
      ? 'warn'
      : dishAvailability.some((availability) => availability.status === 'ok')
        ? 'ok'
        : 'none'
  const outItems = [
    ...new Map(
      dishAvailability.flatMap(({ outItems: items }) =>
        items.map((item) => [item.id, item] as const),
      ),
    ).values(),
  ]
  const lowItems = [
    ...new Map(
      dishAvailability.flatMap(({ lowItems: items }) =>
        items.map((item) => [item.id, item] as const),
      ),
    ).values(),
  ]

  return { status, outItems, lowItems }
}
