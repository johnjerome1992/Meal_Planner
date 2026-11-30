import { format } from 'date-fns'
import type { PantryItem } from '../types/models'

export function buildToBuyList(
  items: PantryItem[],
): Record<string, PantryItem[]> {
  const groupedItems = new Map<string, PantryItem[]>()

  for (const item of items) {
    if (item.deleted || !item.needsToBuy) {
      continue
    }

    const categoryItems = groupedItems.get(item.category)
    if (categoryItems) {
      categoryItems.push(item)
    } else {
      groupedItems.set(item.category, [item])
    }
  }

  return Object.fromEntries(
    [...groupedItems.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([category, categoryItems]) => [
        category,
        [...categoryItems].sort((first, second) =>
          first.name.localeCompare(second.name),
        ),
      ]),
  )
}

export function formatToBuyText(
  grouped: Record<string, PantryItem[]>,
  date: Date,
): string {
  const heading = `To Buy (${format(date, 'd MMM yyyy')})`
  const sections = Object.keys(grouped)
    .sort((first, second) => first.localeCompare(second))
    .map((category) => {
      const itemLines = [...grouped[category]]
        .sort((first, second) => first.name.localeCompare(second.name))
        .map((item) => {
          const quantity = item.quantityNote?.trim()
          return `- ${item.name}${quantity ? ` (${quantity})` : ''}`
        })
      return `${category}\n${itemLines.join('\n')}`
    })

  return [heading, ...sections].join('\n\n')
}
