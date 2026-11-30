import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MealPlannerDatabase } from './dexie/db'
import { DexieMealRepository } from './dexie/mealRepo'
import { findOrCreateMeal } from './mealLibrary'

let database: MealPlannerDatabase

beforeEach(async () => {
  database = new MealPlannerDatabase(
    `family-meal-library-test-${globalThis.crypto.randomUUID()}`,
  )
  await database.open()
})

afterEach(async () => {
  await database.delete()
})

describe('findOrCreateMeal', () => {
  it('creates a meal with the current plan and slot when the name is new', async () => {
    const repository = new DexieMealRepository(database)

    const result = await findOrCreateMeal(repository, '  Lentil soup  ', 'daughter', 'dinner')

    expect(result.created).toBe(true)
    expect(result.meal).toMatchObject({
      name: 'Lentil soup',
      category: 'dinner',
      suitableFor: ['daughter'],
      favorite: false,
      ingredientIds: [],
      useCount: 0,
      deleted: false,
    })
    expect(await repository.findByName('lentil soup')).toMatchObject({
      id: result.meal.id,
      name: result.meal.name,
    })
  })

  it('reuses a case-insensitive match instead of creating a duplicate', async () => {
    const repository = new DexieMealRepository(database)
    const meal = {
      id: 'existing-meal',
      name: 'Pasta',
      category: 'lunch' as const,
      suitableFor: ['adults'] as const,
      favorite: true,
      ingredientIds: [],
      useCount: 3,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deleted: false,
    }
    await repository.upsert({ ...meal, suitableFor: [...meal.suitableFor] })

    const result = await findOrCreateMeal(repository, 'pAsTa', 'daughter', 'dinner')

    expect(result).toEqual({ meal: await repository.get('existing-meal'), created: false })
    expect(await repository.list()).toHaveLength(1)
  })
})
