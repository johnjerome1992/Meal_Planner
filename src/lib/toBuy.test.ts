import { describe, expect, it } from 'vitest'
import type { PantryItem } from '../types/models'
import { buildToBuyList, formatToBuyText } from './toBuy'

function pantryItem(
  overrides: Partial<PantryItem> & Pick<PantryItem, 'id' | 'name' | 'category'>,
): PantryItem {
  return {
    status: 'in_stock',
    needsToBuy: true,
    bought: false,
    createdAt: '',
    updatedAt: '',
    deleted: false,
    ...overrides,
  }
}

describe('buildToBuyList', () => {
  it('filters deleted and unflagged items, then sorts categories and names', () => {
    const grouped = buildToBuyList([
      pantryItem({ id: '1', name: 'Milk', category: 'Dairy' }),
      pantryItem({ id: '2', name: 'Cheese', category: 'Dairy' }),
      pantryItem({ id: '3', name: 'Apples', category: 'Fruit' }),
      pantryItem({
        id: '4',
        name: 'Bread',
        category: 'Bakery',
        needsToBuy: false,
      }),
      pantryItem({
        id: '5',
        name: 'Old milk',
        category: 'Dairy',
        deleted: true,
      }),
    ])

    expect(Object.keys(grouped)).toEqual(['Dairy', 'Fruit'])
    expect(grouped.Dairy.map((item) => item.name)).toEqual(['Cheese', 'Milk'])
    expect(grouped.Fruit.map((item) => item.name)).toEqual(['Apples'])
    expect(grouped.Bakery).toBeUndefined()
  })
})

describe('formatToBuyText', () => {
  it('formats the date, sorted groups, item names, and quantity notes', () => {
    const grouped = buildToBuyList([
      pantryItem({
        id: '1',
        name: 'Tomatoes',
        category: 'Vegetables',
        quantityNote: '2 kg',
      }),
      pantryItem({ id: '2', name: 'Milk', category: 'Dairy' }),
      pantryItem({ id: '3', name: 'Cheese', category: 'Dairy' }),
    ])

    expect(formatToBuyText(grouped, new Date(2026, 11, 1))).toBe(
      'To Buy (1 Dec 2026)\n\n' +
        'Dairy\n- Cheese\n- Milk\n\n' +
        'Vegetables\n- Tomatoes (2 kg)',
    )
  })

  it('formats an empty list with only the dated heading', () => {
    expect(formatToBuyText({}, new Date(2026, 11, 1))).toBe(
      'To Buy (1 Dec 2026)',
    )
  })
})
