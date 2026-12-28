import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react'
import { PageTitle } from '../../components/PageTitle'
import { QueryNotice } from '../../components/QueryNotice'
import { useRepositories } from '../../data/DataProvider'
import { usePantryItems } from '../../data/hooks'
import { createId } from '../../lib/id'
import type { PantryItem } from '../../types/models'
import { en } from '../../i18n/en'
import { PantryRow } from './PantryRow'
import { PantryUndoToast } from './PantryUndoToast'

type PantryFilter = 'all' | 'low' | 'out' | 'toBuy'

const pantryFilters: Array<{ value: PantryFilter; label: string }> = [
  { value: 'all', label: en.pantry.all },
  { value: 'low', label: en.pantry.low },
  { value: 'out', label: en.pantry.out },
  { value: 'toBuy', label: en.pantry.toBuy },
]

export function PantryPage() {
  const { pantry } = useRepositories()
  const itemsQuery = usePantryItems()
  const items = itemsQuery.data
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<PantryFilter>('all')
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(en.pantry.otherCategory)
  const [undoItem, setUndoItem] = useState<PantryItem | null>(null)
  const [error, setError] = useState<string>()
  const [adding, setAdding] = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  )
  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const dismissUndo = useCallback(() => setUndoItem(null), [])

  const duplicate = (items ?? []).find(
    (item) => item.name.toLowerCase() === name.trim().toLowerCase(),
  )

  const groups = useMemo(() => {
    const query = search.trim().toLowerCase()
    const groupedItems = new Map<string, { label: string; items: PantryItem[] }>()

    for (const item of items ?? []) {
      const matchesSearch =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        (item.quantityNote?.toLowerCase().includes(query) ?? false)
      const matchesFilter =
        filter === 'all' ||
        (filter === 'low' && item.status === 'low') ||
        (filter === 'out' && item.status === 'out') ||
        (filter === 'toBuy' && item.needsToBuy)

      if (!matchesSearch || !matchesFilter) {
        continue
      }

      const label = item.category.trim() || en.pantry.otherCategory
      const key = label.toLowerCase()
      const group = groupedItems.get(key)
      if (group) {
        group.items.push(item)
      } else {
        groupedItems.set(key, { label, items: [item] })
      }
    }

    return [...groupedItems.values()]
      .map((group) => ({
        ...group,
        items: group.items.sort((first, second) =>
          first.name.localeCompare(second.name),
        ),
      }))
      .sort((first, second) => first.label.localeCompare(second.label))
  }, [filter, items, search])

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const itemName = name.trim()
    const itemCategory = category.trim()
    if (adding || !itemName || !itemCategory || duplicate || items === undefined) {
      return
    }

    setAdding(true)
    setError(undefined)
    const timestamp = new Date().toISOString()
    const item: PantryItem = {
      id: createId(),
      name: itemName,
      category: itemCategory,
      status: 'in_stock',
      needsToBuy: false,
      bought: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      deleted: false,
    }

    try {
      await pantry.upsert(item)
      setName('')
      nameInputRef.current?.focus()
    } catch {
      setError(en.pantry.addError)
    } finally {
      setAdding(false)
    }
  }

  async function updateItem(item: PantryItem) {
    setError(undefined)
    try {
      await pantry.upsert(item)
    } catch {
      setError(en.pantry.saveError)
    }
  }

  async function deleteItem(item: PantryItem) {
    setError(undefined)
    try {
      await pantry.remove(item.id)
      setUndoItem(item)
    } catch {
      setError(en.pantry.deleteError)
    }
  }

  return (
    <section aria-labelledby="pantry-title" aria-busy={items === undefined}>
      <PageTitle id="pantry-title" title={en.navigation.pantry} />

      <form
        onSubmit={(event) => void addItem(event)}
        className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
      >
        <label>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.pantry.name}
          </span>
          <input
            ref={nameInputRef}
            type="text"
            required
            value={name}
            placeholder={en.pantry.namePlaceholder}
            onChange={(event) => setName(event.currentTarget.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.pantry.category}
          </span>
          <input
            type="text"
            required
            list="pantry-category-suggestions"
            value={category}
            placeholder={en.pantry.categoryPlaceholder}
            onChange={(event) => setCategory(event.currentTarget.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
          <datalist id="pantry-category-suggestions">
            {en.pantry.categorySuggestions.map((suggestion) => (
              <option key={suggestion} value={suggestion} />
            ))}
          </datalist>
        </label>

        <button
          type="submit"
          disabled={
            adding ||
            items === undefined ||
            !name.trim() ||
            !category.trim() ||
            Boolean(duplicate)
          }
          className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-60"
        >
          + {en.pantry.addItem}
        </button>

        {duplicate && (
          <p
            role="alert"
            className="text-sm font-medium text-amber-800 sm:col-span-3"
          >
            {en.pantry.duplicateName(duplicate.name)}
          </p>
        )}
      </form>

      {error && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {items !== undefined && (
        <QueryNotice error={itemsQuery.error} onRetry={itemsQuery.refetch} />
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.pantry.searchLabel}
          </span>
          <input
            type="search"
            value={search}
            placeholder={en.pantry.searchPlaceholder}
            onChange={(event) => setSearch(event.currentTarget.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
        </label>
        <div
          role="group"
          aria-label={en.pantry.filtersLabel}
          className="flex flex-wrap gap-2"
        >
          {pantryFilters.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filter === option.value}
              onClick={() => setFilter(option.value)}
              className={[
                'min-h-11 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
                filter === option.value
                  ? 'border-[#b9cbb8] bg-[#eef4ed] text-[#355d3d]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              ].join(' ')}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {items === undefined ? (
        itemsQuery.error ? (
          <QueryNotice error={itemsQuery.error} onRetry={itemsQuery.refetch} />
        ) : (
          <p role="status" className="mt-6 text-sm text-slate-500">
            {en.pantry.loading}
          </p>
        )
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-600">
          <span className="block font-medium text-slate-800">
            {en.pantry.emptyTitle}
          </span>
          <span className="mt-1 block">{en.pantry.emptyDescription}</span>
        </p>
      ) : groups.length === 0 ? (
        <p role="status" className="mt-6 rounded-xl bg-white px-5 py-8 text-center text-sm text-slate-600">
          {en.pantry.noResults}
        </p>
      ) : (
        <div className="mt-5 space-y-3">
          {groups.map((group) => {
            const key = group.label.toLowerCase()
            return (
              <details
                key={key}
                open={expandedGroups[key] ?? true}
                onToggle={(event) => {
                  const expanded = event.currentTarget.open
                  setExpandedGroups((current) => ({
                    ...current,
                    [key]: expanded,
                  }))
                }}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 bg-[#f5f7f5] px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] [&::-webkit-details-marker]:hidden">
                  <span className="font-semibold text-slate-800">
                    {group.label}
                  </span>
                  <span className="text-sm text-slate-500">
                    {en.pantry.itemCount(group.items.length)}
                  </span>
                </summary>
                <ul className="px-4">
                  {group.items.map((item) => (
                    <PantryRow
                      key={item.id}
                      item={item}
                      onUpdate={(updatedItem) => void updateItem(updatedItem)}
                      onDelete={(deletedItem) => void deleteItem(deletedItem)}
                    />
                  ))}
                </ul>
              </details>
            )
          })}
        </div>
      )}

      {undoItem && (
        <PantryUndoToast
          key={undoItem.id}
          item={undoItem}
          onDismiss={dismissUndo}
        />
      )}
    </section>
  )
}
