import type { PantryItem, StockStatus } from '../../types/models'
import { normalizePantryItem } from '../../lib/pantryItem'

export function withStockStatus(
  item: PantryItem,
  status: StockStatus,
): PantryItem {
  return normalizePantryItem({
    ...item,
    status,
    needsToBuy:
      status === 'out'
        ? true
        : status === 'in_stock'
          ? false
          : item.needsToBuy,
  })
}
