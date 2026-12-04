import { useEffect, useState } from 'react'
import type { PantryItem, StockStatus } from '../../types/models'
import { en } from '../../i18n/en'
import { withStockStatus } from './pantryStatus'

const stockStatuses: Array<{
  status: StockStatus
  label: string
  dotClass: string
}> = [
  { status: 'in_stock', label: en.pantry.inStock, dotClass: 'bg-emerald-600' },
  { status: 'low', label: en.pantry.low, dotClass: 'bg-amber-500' },
  { status: 'out', label: en.pantry.out, dotClass: 'bg-red-600' },
]

export function PantryRow({
  item,
  onUpdate,
  onDelete,
}: {
  item: PantryItem
  onUpdate: (item: PantryItem) => void
  onDelete: (item: PantryItem) => void
}) {
  const [quantityNote, setQuantityNote] = useState(item.quantityNote ?? '')

  useEffect(() => {
    setQuantityNote(item.quantityNote ?? '')
  }, [item.quantityNote])

  function saveQuantityNote() {
    const updatedNote = quantityNote.trim() || undefined
    if (updatedNote !== item.quantityNote) {
      onUpdate({ ...item, quantityNote: updatedNote })
    }
  }

  return (
    <li className="flex flex-col gap-3 border-t border-slate-100 py-4 first:border-t-0 sm:gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0 flex-1">
        <h3 className="break-words font-semibold text-slate-900">{item.name}</h3>
        <p className="mt-1 text-xs text-slate-500">{item.category}</p>
        <div
          role="group"
          aria-label={en.pantry.statusLabel(item.name)}
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {stockStatuses.map(({ status, label, dotClass }) => (
            <button
              key={status}
              type="button"
              aria-pressed={item.status === status}
              onClick={() => onUpdate(withStockStatus(item, status))}
              className={[
                'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
                item.status === status
                  ? 'border-slate-400 bg-slate-50 text-slate-900'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              ].join(' ')}
            >
              <span
                aria-hidden="true"
                className={`size-2 shrink-0 rounded-full ${dotClass}`}
              />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2 sm:gap-3">
        <label className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-slate-700 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#426d4c]">
          <input
            type="checkbox"
            checked={item.needsToBuy}
            onChange={(event) =>
              onUpdate({
                ...item,
                needsToBuy: event.currentTarget.checked,
                bought: event.currentTarget.checked ? item.bought : false,
              })
            }
            className="size-4 accent-[#426d4c]"
          />
          {en.pantry.buy}
        </label>

        <label className="min-w-36 flex-1 sm:flex-none">
          <span className="sr-only">
            {en.pantry.quantityLabel(item.name)}
          </span>
          <input
            type="text"
            value={quantityNote}
            placeholder={en.pantry.quantityPlaceholder}
            onChange={(event) => setQuantityNote(event.currentTarget.value)}
            onBlur={saveQuantityNote}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              }
            }}
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] sm:w-40"
          />
        </label>

        <button
          type="button"
          aria-label={en.pantry.deleteItem(item.name)}
          onClick={() => onDelete(item)}
          className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
        >
          {en.pantry.delete}
        </button>
      </div>
    </li>
  )
}
