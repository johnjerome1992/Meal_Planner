import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MealRepository } from './repositories'
import { findOrCreateMeal } from './mealLibrary'
import type { Meal } from '../types/models'

function createMealRepository(): MealRepository {
  const records = new Map<string, Meal>()
  return {
    list: async () => [...records.values()].filter((meal) => !meal.deleted),
    get: async (id) => records.get(id),
    upsert: async (meal) => {
      records.set(meal.id, meal)
      return meal
    },
    remove: async (id) => {
      const meal = records.get(id)
      if (meal) {
        records.set(id, { ...meal, deleted: true })
      }
    },
    findByName: async (name) =>
      [...records.values()].find(
        (meal) =>
          !meal.deleted && meal.name.toLowerCase() === name.toLowerCase(),
      ),
  }
}

describe('findOrCreateMeal', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { onLine: true })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('creates a meal with the current plan and slot when the name is new', async () => {
    const repository = createMealRepository()

    const result = await findOrCreateMeal(
      repository,
      '  Lentil soup  ',
      'daughter',
      'dinner',
    )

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
    const repository = createMealRepository()
    const meal: Meal = {
      id: 'existing-meal',
      name: 'Pasta',
      category: 'lunch',
      suitableFor: ['adults'],
      favorite: true,
      ingredientIds: [],
      useCount: 3,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deleted: false,
    }
    await repository.upsert(meal)

    const result = await findOrCreateMeal(
      repository,
      'pAsTa',
      'daughter',
      'dinner',
    )

    expect(result).toEqual({ meal, created: false })
    expect(await repository.list()).toHaveLength(1)
  })

  it('reuses a same-name meal returned by a concurrent insert', async () => {
    const repository = createMealRepository()
    const concurrentlyCreatedMeal: Meal = {
      id: 'concurrent-meal',
      name: 'Pasta',
      category: 'lunch',
      suitableFor: ['adults'],
      favorite: false,
      ingredientIds: [],
      useCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deleted: false,
    }
    vi.spyOn(repository, 'findByName').mockResolvedValue(undefined)
    vi.spyOn(repository, 'upsert').mockResolvedValue(concurrentlyCreatedMeal)

    const result = await findOrCreateMeal(
      repository,
      'pasta',
      'daughter',
      'dinner',
    )

    expect(result).toEqual({
      meal: concurrentlyCreatedMeal,
      created: false,
    })
  })
})
