import { describe, expect, it } from 'vitest'
import type { PantryItem } from '../../types/models'
import { withStockStatus } from './pantryStatus'

const item: PantryItem = {
  id: 'item-1',
  name: 'Milk',
  category: 'Dairy',
  status: 'in_stock',
  needsToBuy: false,
  bought: false,
  createdAt: '',
  updatedAt: '',
  deleted: false,
}

describe('withStockStatus', () => {
  it('checks Buy when status changes to Out', () => {
    expect(withStockStatus(item, 'out')).toMatchObject({
      status: 'out',
      needsToBuy: true,
    })
  })

  it('clears Buy when status changes to In stock', () => {
    expect(
      withStockStatus(
        { ...item, status: 'out', needsToBuy: true, bought: true },
        'in_stock',
      ),
    ).toMatchObject({ status: 'in_stock', needsToBuy: false, bought: false })
  })

  it('preserves the manual Buy choice when status changes to Low', () => {
    expect(withStockStatus(item, 'low')).toMatchObject({
      status: 'low',
      needsToBuy: false,
    })
    expect(
      withStockStatus({ ...item, needsToBuy: true }, 'low'),
    ).toMatchObject({ status: 'low', needsToBuy: true })
  })
})
