import type { MealSlot } from '../../types/models'
import { en } from '../../i18n/en'

export const mealSlots: Array<{ slot: MealSlot; label: string }> = [
  { slot: 'breakfast', label: en.planner.slots.breakfast },
  { slot: 'lunch', label: en.planner.slots.lunch },
  { slot: 'snack', label: en.planner.slots.snacks },
  { slot: 'dinner', label: en.planner.slots.dinner },
]
