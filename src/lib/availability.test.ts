import { describe, expect, it } from 'vitest'
import type { Meal, PantryItem } from '../types/models'
import { getCellAvailability, getMealAvailability } from './availability'

const meal: Meal = {
  id: 'meal-1',
  name: 'Pasta',
  ingredientIds: ['cheese', 'cream', 'tomatoes'],
  suitableFor: ['adults'],
  favorite: false,
  useCount: 0,
  createdAt: '',
  updatedAt: '',
  deleted: false,
}

function item(
  id: string,
  status: PantryItem['status'],
  deleted = false,
): PantryItem {
  return {
    id,
    name: id,
    category: 'Pantry',
    status,
    needsToBuy: false,
    bought: false,
    createdAt: '',
    updatedAt: '',
    deleted,
  }
}

describe('getMealAvailability', () => {
  it('returns none when a meal has no ingredient links', () => {
    expect(
      getMealAvailability({ ...meal, ingredientIds: [] }, [
        item('cheese', 'out'),
      ]),
    ).toEqual({ status: 'none', outItems: [], lowItems: [] })
  })

  describe('getCellAvailability', () => {
    it('uses the worst linked dish status and combines missing ingredients', () => {
      const inStockMeal = { ...meal, id: 'in-stock', ingredientIds: ['tomatoes'] }
      const lowMeal = { ...meal, id: 'low-meal', ingredientIds: ['cheese'] }
      const outMeal = { ...meal, id: 'out-meal', ingredientIds: ['cream'] }
      const unlinkedMeal = { ...meal, id: 'unlinked', ingredientIds: [] }
      const meals = [inStockMeal, lowMeal, outMeal, unlinkedMeal]

      expect(
        getCellAvailability(
          meals.map(({ id }) => ({ mealId: id })),
          meals,
          [
            item('tomatoes', 'in_stock'),
            item('cheese', 'low'),
            item('cream', 'out'),
          ],
        ),
      ).toEqual({
        status: 'bad',
        outItems: [item('cream', 'out')],
        lowItems: [item('cheese', 'low')],
      })
    })

    it('returns warn over ok and ignores dishes without active ingredient links', () => {
      const inStockMeal = { ...meal, id: 'in-stock', ingredientIds: ['tomatoes'] }
      const lowMeal = { ...meal, id: 'low-meal', ingredientIds: ['cheese'] }
      const unlinkedMeal = { ...meal, id: 'unlinked', ingredientIds: [] }
      const meals = [inStockMeal, lowMeal, unlinkedMeal]

      expect(
        getCellAvailability(
          meals.map(({ id }) => ({ mealId: id })),
          meals,
          [
            item('tomatoes', 'in_stock'),
            item('cheese', 'low'),
            item('missing', 'out', true),
          ],
        ),
      ).toMatchObject({ status: 'warn', lowItems: [{ id: 'cheese' }] })
    })
  })

  it('returns none when no linked active pantry items exist', () => {
    expect(getMealAvailability(meal, [item('cheese', 'out', true)])).toMatchObject({
      status: 'none',
    })
  })

  it('returns ok when every linked item is in stock', () => {
    expect(
      getMealAvailability(meal, [
        item('cheese', 'in_stock'),
        item('cream', 'in_stock'),
      ]),
    ).toMatchObject({ status: 'ok', outItems: [], lowItems: [] })
  })

  it('returns warn for low items and bad when any linked item is out', () => {
    const pantry = [
      item('cheese', 'low'),
      item('cream', 'out'),
      item('tomatoes', 'in_stock'),
    ]

    expect(getMealAvailability(meal, pantry)).toMatchObject({
      status: 'bad',
      outItems: [{ id: 'cream' }],
      lowItems: [{ id: 'cheese' }],
    })
    expect(getMealAvailability(meal, pantry.slice(0, 1))).toMatchObject({
      status: 'warn',
      lowItems: [{ id: 'cheese' }],
    })
  })
})
