import type { PantryItem, StockStatus } from '../../types/models'

export function withStockStatus(
  item: PantryItem,
  status: StockStatus,
): PantryItem {
  return {
    ...item,
    status,
    needsToBuy:
      status === 'out'
        ? true
        : status === 'in_stock'
          ? false
          : item.needsToBuy,
    bought: status === 'in_stock' ? false : item.bought,
  }
}
