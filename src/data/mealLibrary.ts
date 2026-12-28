import type { MealRepository } from './repositories'
import type { Meal, MealSlot, PlanType } from '../types/models'
import { assertOnline } from './supabase/offline'
import { createId } from '../lib/id'

export async function findOrCreateMeal(
  meals: MealRepository,
  name: string,
  plan: PlanType,
  slot: MealSlot,
): Promise<{ meal: Meal; created: boolean }> {
  const normalizedName = name.trim()
  if (!normalizedName) {
    throw new Error('A meal name is required.')
  }

  assertOnline()
  const existing = await meals.findByName(normalizedName)
  if (existing) {
    return { meal: existing, created: false }
  }

  const timestamp = new Date().toISOString()
  const meal: Meal = {
    id: createId(),
    name: normalizedName,
    category: slot,
    suitableFor: [plan],
    favorite: false,
    ingredientIds: [],
    useCount: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
    deleted: false,
  }

  try {
    const savedMeal = await meals.upsert(meal)
    return {
      meal: savedMeal ?? meal,
      created: !savedMeal || savedMeal.id === meal.id,
    }
  } catch (error) {
    const concurrentlyCreated = await meals.findByName(normalizedName)
    if (concurrentlyCreated) {
      return { meal: concurrentlyCreated, created: false }
    }
    throw error
  }
}
