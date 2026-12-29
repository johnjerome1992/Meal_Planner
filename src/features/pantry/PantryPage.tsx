import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { PageHeader } from '../../components/PageHeader'
import { QueryNotice } from '../../components/QueryNotice'
import { Toast } from '../../components/Toast'
import { useRepositories } from '../../data/DataProvider'
import { usePantryItems } from '../../data/hooks'
import { createId } from '../../lib/id'
import type { PantryItem, StockStatus } from '../../types/models'
import { en } from '../../i18n/en'
import { PantryRow } from './PantryRow'
import { PantryUndoToast } from './PantryUndoToast'
import { withStockStatus } from './pantryStatus'

type PantryFilter = 'all' | 'low' | 'out' | 'toBuy'

const pantryFilters: Array<{ value: PantryFilter; label: string }> = [
  { value: 'all', label: en.pantry.all },
  { value: 'low', label: en.pantry.low },
  { value: 'out', label: en.pantry.out },
  { value: 'toBuy', label: en.pantry.toBuy },
]

function statusLabel(status: StockStatus) {
  if (status === 'low') return en.pantry.low
  if (status === 'out') return en.pantry.out
  return en.pantry.inStock
}

function nextStatus(status: StockStatus): StockStatus {
  if (status === 'in_stock') return 'low'
  if (status === 'low') return 'out'
  return 'in_stock'
}

function CategoryPickerSheet({
  open,
  title,
  options,
  value,
  onChoose,
  onClose,
}: {
  open: boolean
  title: string
  options: string[]
  value: string
  onChoose: (category: string) => void
  onClose: () => void
}) {
  if (!open) return null
  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end bg-slate-950/35"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bottom-sheet-enter flex max-h-[70dvh] w-full flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <header className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-slate-200 px-3 pt-[env(safe-area-inset-top)] pb-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-medium text-slate-700"
          >
            {en.planner.cancel}
          </button>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 justify-self-end rounded-lg px-3 text-sm font-semibold text-[#355d3d]"
          >
            Done
          </button>
        </header>
        <div
          role="radiogroup"
          aria-label={title}
          className="overflow-y-auto px-3 py-2"
        >
          {options.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={value === option}
              onClick={() => onChoose(option)}
              className={[
                'flex min-h-12 w-full items-center justify-between rounded-lg px-3 text-left text-[16px]',
                value === option
                  ? 'bg-[#eef4ed] font-semibold text-[#355d3d]'
                  : 'text-slate-800',
              ].join(' ')}
            >
              <span>{option}</span>
              {value === option && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      </section>
    </div>,
    document.body,
  )
}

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
  const [phoneExpandedGroups, setPhoneExpandedGroups] = useState<
    Record<string, boolean>
  >({})
  const [addSheetOpen, setAddSheetOpen] = useState(false)
  const [addedAny, setAddedAny] = useState(false)
  const [addName, setAddName] = useState('')
  const [addCategory, setAddCategory] = useState(() => {
    const saved = window.localStorage.getItem('pantry-last-category')
    return saved || en.pantry.otherCategory
  })
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false)
  const [categoryPickerTarget, setCategoryPickerTarget] = useState<
    'add' | 'edit'
  >('add')
  const [editItem, setEditItem] = useState<PantryItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editCategory, setEditCategory] = useState('')
  const [editQuantity, setEditQuantity] = useState('')
  const [editStatus, setEditStatus] = useState<StockStatus>('in_stock')
  const [editBuy, setEditBuy] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [addedToast, setAddedToast] = useState<string>()
  const [statusUndo, setStatusUndo] = useState<{
    item: PantryItem
    previous: PantryItem
  } | null>(null)
  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const addNameInputRef = useRef<HTMLInputElement | null>(null)
  const dismissUndo = useCallback(() => setUndoItem(null), [])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('pantry-phone-expanded-groups')
      if (saved) {
        setPhoneExpandedGroups(JSON.parse(saved) as Record<string, boolean>)
      }
    } catch {
      setPhoneExpandedGroups({})
    }
  }, [])

  const categoryOptions = useMemo(() => {
    const categories = new Set<string>(en.pantry.categorySuggestions)
    for (const item of items ?? []) {
      const category = item.category.trim()
      if (category) categories.add(category)
    }
    return [...categories].sort((first, second) =>
      first.localeCompare(second),
    )
  }, [items])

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

  function openAddSheet() {
    setAddName('')
    setAddedAny(false)
    setAddSheetOpen(true)
    window.requestAnimationFrame(() => addNameInputRef.current?.focus())
  }

  function closeAddSheet() {
    setAddSheetOpen(false)
    setAddedAny(false)
  }

  async function addPhoneItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const itemName = addName.trim()
    if (
      adding ||
      !itemName ||
      items === undefined ||
      (items ?? []).some(
        (item) => item.name.toLowerCase() === itemName.toLowerCase(),
      )
    ) {
      return
    }

    setAdding(true)
    setError(undefined)
    const timestamp = new Date().toISOString()
    const item: PantryItem = {
      id: createId(),
      name: itemName,
      category: addCategory.trim() || en.pantry.otherCategory,
      status: 'in_stock',
      needsToBuy: false,
      bought: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      deleted: false,
    }
    try {
      await pantry.upsert(item)
      window.localStorage.setItem('pantry-last-category', item.category)
      setAddedAny(true)
      setAddName('')
      setAddedToast(en.pantry.added(itemName))
      window.requestAnimationFrame(() => addNameInputRef.current?.focus())
    } catch {
      setError(en.pantry.addError)
    } finally {
      setAdding(false)
    }
  }

  function openEditSheet(item: PantryItem) {
    setEditItem(item)
    setEditName(item.name)
    setEditCategory(item.category)
    setEditQuantity(item.quantityNote ?? '')
    setEditStatus(item.status)
    setEditBuy(item.needsToBuy)
  }

  async function savePhoneEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editItem || savingEdit || !editName.trim()) return

    setSavingEdit(true)
    setError(undefined)
    const timestamp = new Date().toISOString()
    const updated: PantryItem = {
      ...editItem,
      name: editName.trim(),
      category: editCategory.trim() || en.pantry.otherCategory,
      quantityNote: editQuantity.trim() || undefined,
      status: editStatus,
      needsToBuy:
        editStatus === 'out'
          ? true
          : editStatus === 'in_stock'
            ? false
            : editBuy,
      bought:
        editStatus === 'out'
          ? editItem.bought
          : editStatus === 'in_stock'
            ? false
            : editBuy
              ? editItem.bought
              : false,
      updatedAt: timestamp,
    }
    try {
      await pantry.upsert(updated)
      setEditItem(null)
    } catch {
      setError(en.pantry.saveError)
    } finally {
      setSavingEdit(false)
    }
  }

  async function cyclePhoneStatus(item: PantryItem) {
    const previous = item
    const updated = withStockStatus(item, nextStatus(item.status))
    setError(undefined)
    try {
      await pantry.upsert(updated)
      setStatusUndo({ item: updated, previous })
    } catch {
      setError(en.pantry.saveError)
    }
  }

  async function undoPhoneStatus() {
    if (!statusUndo) return
    try {
      await pantry.upsert(statusUndo.previous)
      setStatusUndo(null)
    } catch {
      setError(en.pantry.saveError)
    }
  }

  async function togglePhoneBuy(item: PantryItem, checked: boolean) {
    setError(undefined)
    try {
      await pantry.upsert({
        ...item,
        needsToBuy: checked,
        bought: checked ? item.bought : false,
      })
    } catch {
      setError(en.pantry.saveError)
    }
  }

  async function removePhoneItem(item: PantryItem) {
    setError(undefined)
    try {
      await pantry.remove(item.id)
      setEditItem(null)
      setUndoItem(item)
    } catch {
      setError(en.pantry.deleteError)
    }
  }

  return (
    <section aria-labelledby="pantry-title" aria-busy={items === undefined}>
      <PageHeader
        id="pantry-title"
        title={en.navigation.pantry}
        actions={
          <button
            type="button"
            aria-label={en.pantry.addItem}
            onClick={openAddSheet}
            className="grid size-11 shrink-0 place-items-center rounded-lg text-2xl font-medium text-[#355d3d] hover:bg-[#eef4ed] min-[900px]:hidden"
          >
            <span aria-hidden="true">+</span>
          </button>
        }
      />

      <div className="min-[900px]:hidden">
        <div className="sticky top-[calc(var(--phone-top-bar-height)+env(safe-area-inset-top))] z-[9] -mx-3 border-b border-slate-200 bg-[#f5f7f5]/95 px-3 py-2 backdrop-blur">
          <label>
            <span className="sr-only">{en.pantry.searchLabel}</span>
            <input
              type="search"
              enterKeyHint="search"
              value={search}
              placeholder={en.pantry.searchPlaceholder}
              onChange={(event) => setSearch(event.currentTarget.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-[16px] text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
          </label>
          <div
            role="group"
            aria-label={en.pantry.filtersLabel}
            className="-mx-3 mt-2 flex min-h-9 overflow-x-auto px-3 pb-0.5"
          >
            {pantryFilters.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
                className={[
                  'mr-2 h-9 shrink-0 rounded-full border px-3 text-[13px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
                  filter === option.value
                    ? 'border-[#b9cbb8] bg-[#eef4ed] text-[#355d3d]'
                    : 'border-slate-200 bg-white text-slate-600',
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
            <p role="status" className="mt-5 text-[13px] text-slate-500">
              {en.pantry.loading}
            </p>
          )
        ) : items.length === 0 ? (
          <p role="status" className="mt-5 text-center text-[13px] text-slate-600">
            {en.pantry.emptyTitle}
          </p>
        ) : groups.length === 0 ? (
          <p role="status" className="mt-5 text-center text-[13px] text-slate-600">
            {en.pantry.noResults}
          </p>
        ) : (
          <div className="mt-2">
            {groups.map((group) => {
              const key = group.label.toLowerCase()
              const expanded = phoneExpandedGroups[key] ?? true
              return (
                <section key={key} className="border-b border-slate-200">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => {
                      const next = !expanded
                      setPhoneExpandedGroups((current) => {
                        const updated = { ...current, [key]: next }
                        window.localStorage.setItem(
                          'pantry-phone-expanded-groups',
                          JSON.stringify(updated),
                        )
                        return updated
                      })
                    }}
                    className="flex min-h-[32px] w-full items-center justify-between px-0 text-left text-[13px] text-slate-600"
                  >
                    <span className="font-medium">{group.label}</span>
                    <span className="flex items-center gap-2">
                      {en.pantry.itemCount(group.items.length)}
                      <span aria-hidden="true" className="text-slate-400">
                        {expanded ? '⌃' : '⌄'}
                      </span>
                    </span>
                  </button>
                  {expanded && (
                    <ul className="bg-transparent">
                      {group.items.map((item) => (
                        <li
                          key={item.id}
                          className="grid min-h-[52px] grid-cols-[minmax(0,1fr)_76px_44px] items-center border-t border-slate-100"
                        >
                          <button
                            type="button"
                            onClick={() => openEditSheet(item)}
                            className="min-w-0 self-stretch py-2 pr-2 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#426d4c]"
                          >
                            <span className="block truncate text-[16px] font-medium text-slate-900">
                              {item.name}
                            </span>
                            {item.quantityNote && (
                              <span className="mt-0.5 block truncate text-[13px] text-slate-500">
                                {item.quantityNote}
                              </span>
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label={en.pantry.statusLabel(item.name)}
                            onClick={() => void cyclePhoneStatus(item)}
                            className={[
                              'mr-1 inline-flex min-h-11 min-w-[68px] items-center justify-center rounded-full px-2 text-[13px] font-medium',
                              item.status === 'in_stock'
                                ? 'bg-emerald-50 text-emerald-800'
                                : item.status === 'low'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-red-50 text-red-800',
                            ].join(' ')}
                          >
                            {statusLabel(item.status)}
                          </button>
                          <label className="grid size-11 place-items-center justify-self-end">
                            <span className="sr-only">{en.pantry.buy}</span>
                            <input
                              type="checkbox"
                              checked={item.needsToBuy}
                              onChange={(event) =>
                                void togglePhoneBuy(
                                  item,
                                  event.currentTarget.checked,
                                )
                              }
                              className="size-5 accent-[#426d4c]"
                            />
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        )}
      </div>

      <div className="hidden min-[900px]:block">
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
      </div>

      {undoItem && (
        <PantryUndoToast
          key={undoItem.id}
          item={undoItem}
          onDismiss={dismissUndo}
        />
      )}

      {addedToast && (
        <Toast message={addedToast} onDismiss={() => setAddedToast(undefined)} />
      )}

      {statusUndo && (
        <Toast
          key={statusUndo.item.id}
          message={en.pantry.statusChanged(
            statusUndo.item.name,
            statusLabel(statusUndo.item.status),
          )}
          actionLabel={en.toast.undo}
          onAction={() => void undoPhoneStatus()}
          onDismiss={() => setStatusUndo(null)}
        />
      )}

      {addSheetOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-end bg-slate-950/35"
            onClick={(event) => {
              if (event.target === event.currentTarget && !adding) closeAddSheet()
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-pantry-title"
              className="bottom-sheet-enter flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-white pt-[env(safe-area-inset-top)]"
            >
              <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-slate-200 px-3 pb-2">
                <button
                  type="button"
                  disabled={adding}
                  onClick={closeAddSheet}
                  className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-medium text-slate-700"
                >
                  {addedAny ? 'Done' : en.pantry.cancel}
                </button>
                <h2
                  id="add-pantry-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {en.pantry.addSheetTitle}
                </h2>
                <button
                  type="submit"
                  form="phone-add-pantry"
                  disabled={
                    adding ||
                    !addName.trim() ||
                    (items ?? []).some(
                      (item) =>
                        item.name.toLowerCase() ===
                        addName.trim().toLowerCase(),
                    )
                  }
                  className="min-h-11 justify-self-end rounded-lg px-3 text-sm font-semibold text-[#355d3d] disabled:opacity-50"
                >
                  {en.pantry.addItem}
                </button>
              </header>
              <form
                id="phone-add-pantry"
                className="flex-1 space-y-4 overflow-y-auto px-3 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
                onSubmit={(event) => void addPhoneItem(event)}
              >
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
                    {en.pantry.name}
                  </span>
                  <input
                    ref={addNameInputRef}
                    type="text"
                    enterKeyHint="go"
                    autoComplete="off"
                    value={addName}
                    placeholder={en.pantry.namePlaceholder}
                    onChange={(event) => setAddName(event.currentTarget.value)}
                    className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-[16px] text-slate-900"
                  />
                </label>
                {addName.trim() &&
                  (items ?? []).some(
                    (item) =>
                      item.name.toLowerCase() ===
                      addName.trim().toLowerCase(),
                  ) && (
                    <p role="alert" className="text-[13px] text-amber-800">
                      {en.pantry.duplicateName(addName.trim())}
                    </p>
                  )}
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
                    {en.pantry.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryPickerTarget('add')
                      setCategoryPickerOpen(true)
                    }}
                    className="flex min-h-11 w-full items-center justify-between rounded-lg border border-slate-300 px-3 text-left text-[16px] text-slate-900"
                  >
                    <span>{addCategory}</span>
                    <span aria-hidden="true" className="text-slate-400">⌄</span>
                  </button>
                </div>
                {error && (
                  <p role="alert" className="text-[13px] font-medium text-red-700">
                    {error}
                  </p>
                )}
              </form>
            </section>
          </div>,
          document.body,
        )}

      {editItem &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] flex items-end bg-slate-950/35"
            onClick={(event) => {
              if (event.target === event.currentTarget && !savingEdit) {
                setEditItem(null)
              }
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="edit-pantry-title"
              className="bottom-sheet-enter flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-white pt-[env(safe-area-inset-top)]"
            >
              <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-slate-200 px-3 pb-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditItem(null)}
                  className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-medium text-slate-700"
                >
                  {en.pantry.cancel}
                </button>
                <h2
                  id="edit-pantry-title"
                  className="text-base font-semibold text-slate-900"
                >
                  {en.pantry.editSheetTitle}
                </h2>
                <button
                  type="submit"
                  form="phone-edit-pantry"
                  disabled={savingEdit || !editName.trim()}
                  className="min-h-11 justify-self-end rounded-lg px-3 text-sm font-semibold text-[#355d3d] disabled:opacity-50"
                >
                  Save
                </button>
              </header>
              <form
                id="phone-edit-pantry"
                className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
                onSubmit={(event) => void savePhoneEdit(event)}
              >
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
                    {en.pantry.name}
                  </span>
                  <input
                    type="text"
                    enterKeyHint="done"
                    value={editName}
                    onChange={(event) => setEditName(event.currentTarget.value)}
                    className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-[16px] text-slate-900"
                  />
                </label>
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
                    {en.pantry.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryPickerTarget('edit')
                      setCategoryPickerOpen(true)
                    }}
                    className="flex min-h-11 w-full items-center justify-between rounded-lg border border-slate-300 px-3 text-left text-[16px] text-slate-900"
                  >
                    <span>{editCategory}</span>
                    <span aria-hidden="true" className="text-slate-400">⌄</span>
                  </button>
                </div>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
                    {en.pantry.quantityNote}
                  </span>
                  <input
                    type="text"
                    enterKeyHint="done"
                    value={editQuantity}
                    placeholder={en.pantry.quantityPlaceholder}
                    onChange={(event) => setEditQuantity(event.currentTarget.value)}
                    className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-[16px] text-slate-900"
                  />
                </label>
                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
                    {en.pantry.statusLabel(editName)}
                  </span>
                  <div
                    role="group"
                    className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 p-1"
                  >
                    {(['in_stock', 'low', 'out'] as StockStatus[]).map((status) => (
                      <button
                        key={status}
                        type="button"
                        aria-pressed={editStatus === status}
                        onClick={() => {
                          setEditStatus(status)
                          if (status === 'out') setEditBuy(true)
                          if (status === 'in_stock') setEditBuy(false)
                        }}
                        className={[
                          'min-h-11 rounded-lg px-2 text-[13px] font-medium',
                          editStatus === status
                            ? 'bg-[#eef4ed] text-[#355d3d]'
                            : 'text-slate-600',
                        ].join(' ')}
                      >
                        {statusLabel(status)}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="flex min-h-11 items-center gap-3 text-[16px] text-slate-800">
                  <input
                    type="checkbox"
                    checked={editBuy}
                    onChange={(event) => setEditBuy(event.currentTarget.checked)}
                    className="size-5 accent-[#426d4c]"
                  />
                  {en.pantry.buy}
                </label>
                {error && (
                  <p role="alert" className="text-[13px] font-medium text-red-700">
                    {error}
                  </p>
                )}
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => void removePhoneItem(editItem)}
                  className="mt-2 min-h-12 w-full rounded-lg bg-red-50 text-[16px] font-semibold text-red-700"
                >
                  {en.pantry.deleteItem(editItem.name)}
                </button>
              </form>
            </section>
          </div>,
          document.body,
        )}

      <CategoryPickerSheet
        open={categoryPickerOpen}
        title={en.pantry.categoryPickerTitle}
        options={categoryOptions}
        value={
          categoryPickerTarget === 'add' ? addCategory : editCategory
        }
        onChoose={(category) => {
          if (categoryPickerTarget === 'add') {
            setAddCategory(category)
          } else {
            setEditCategory(category)
          }
          setCategoryPickerOpen(false)
        }}
        onClose={() => setCategoryPickerOpen(false)}
      />
    </section>
  )
}
