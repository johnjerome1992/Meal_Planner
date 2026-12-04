import type { PantryItem } from '../types/models'

export function normalizePantryItem(item: PantryItem): PantryItem {
  return item.needsToBuy || !item.bought ? item : { ...item, bought: false }
}

export function withBought(
  item: PantryItem,
  bought: boolean,
): PantryItem {
  return normalizePantryItem({ ...item, bought })
}

export function withNeedsToBuy(
  item: PantryItem,
  needsToBuy: boolean,
): PantryItem {
  return normalizePantryItem({ ...item, needsToBuy })
}

export function markPantryItemRestocked(item: PantryItem): PantryItem {
  return normalizePantryItem({
    ...item,
    status: 'in_stock',
    needsToBuy: false,
  })
}
