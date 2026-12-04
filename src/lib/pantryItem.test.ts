import { describe, expect, it } from 'vitest'
import type { PantryItem } from '../types/models'
import {
  markPantryItemRestocked,
  normalizePantryItem,
  withBought,
  withNeedsToBuy,
} from './pantryItem'

const item: PantryItem = {
  id: 'item-1',
  name: 'Milk',
  category: 'Dairy',
  status: 'low',
  needsToBuy: true,
  bought: false,
  createdAt: '',
  updatedAt: '',
  deleted: false,
}

describe('shared pantry bought state', () => {
  it('sets and clears bought while the item is needed', () => {
    expect(withBought(item, true).bought).toBe(true)
    expect(withBought({ ...item, bought: true }, false).bought).toBe(false)
  })

  it('resets bought whenever needsToBuy becomes false', () => {
    expect(withNeedsToBuy({ ...item, bought: true }, false)).toMatchObject({
      needsToBuy: false,
      bought: false,
    })
    expect(
      normalizePantryItem({ ...item, needsToBuy: false, bought: true }),
    ).toMatchObject({ needsToBuy: false, bought: false })
  })

  it('restocks a ticked item and clears both flags', () => {
    expect(
      markPantryItemRestocked({ ...item, status: 'out', bought: true }),
    ).toMatchObject({
      status: 'in_stock',
      needsToBuy: false,
      bought: false,
    })
  })
})
