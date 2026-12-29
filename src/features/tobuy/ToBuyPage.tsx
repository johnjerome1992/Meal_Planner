import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { format } from 'date-fns'
import { PageHeader } from '../../components/PageHeader'
import { QueryNotice } from '../../components/QueryNotice'
import { useRepositories } from '../../data/DataProvider'
import { usePantryItems } from '../../data/hooks'
import { en } from '../../i18n/en'
import type { PantryItem } from '../../types/models'
import { buildToBuyList, formatToBuyText } from '../../lib/toBuy'
import { createId } from '../../lib/id'
import {
  markPantryItemRestocked,
  withBought,
  withNeedsToBuy,
} from '../../lib/pantryItem'

function CategoryPickerSheet({
  open,
  options,
  value,
  onChoose,
  onClose,
}: {
  open: boolean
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
        aria-label={en.toBuy.categoryPickerTitle}
        className="bottom-sheet-enter flex max-h-[70dvh] w-full flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <header className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-slate-200 px-3 pt-[env(safe-area-inset-top)] pb-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 justify-self-start rounded-lg px-2 text-sm font-medium text-slate-700"
          >
            Cancel
          </button>
          <h2 className="text-base font-semibold text-slate-900">
            {en.toBuy.categoryPickerTitle}
          </h2>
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
          aria-label={en.toBuy.categoryPickerTitle}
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

export function ToBuyPage() {
  const { pantry } = useRepositories()
  const itemsQuery = usePantryItems()
  const items = itemsQuery.data
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(en.pantry.otherCategory)
  const [error, setError] = useState<string>()
  const [status, setStatus] = useState<string>()
  const [adding, setAdding] = useState(false)
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false)
  const [restockKeyboardBottom, setRestockKeyboardBottom] = useState<number>()

  const grouped = useMemo(() => buildToBuyList(items ?? []), [items])
  const groups = useMemo(
    () =>
      Object.entries(grouped).sort(([first], [second]) =>
        first.localeCompare(second),
      ),
    [grouped],
  )
  const listedItems = useMemo(
    () => groups.flatMap(([, groupItems]) => groupItems),
    [groups],
  )
  const text = useMemo(
    () => formatToBuyText(grouped, new Date()),
    [grouped],
  )
  const duplicate = (items ?? []).find(
    (item) => item.name.toLowerCase() === name.trim().toLowerCase(),
  )
  const tickedItems = listedItems.filter((item) => item.bought)
  const canShare = typeof navigator.share === 'function'
  const categoryOptions = useMemo(() => {
    const categories = new Set<string>(en.pantry.categorySuggestions)
    for (const item of items ?? []) {
      const itemCategory = item.category.trim()
      if (itemCategory) categories.add(itemCategory)
    }
    return [...categories].sort((first, second) =>
      first.localeCompare(second),
    )
  }, [items])

  useEffect(() => {
    if (!window.matchMedia('(max-width: 899px)').matches) {
      setRestockKeyboardBottom(undefined)
      return
    }
    const update = () => {
      const viewport = window.visualViewport
      if (!viewport) {
        setRestockKeyboardBottom(undefined)
        return
      }
      const keyboardInset =
        window.innerHeight - (viewport.offsetTop + viewport.height)
      setRestockKeyboardBottom(
        keyboardInset > 100 ? keyboardInset + 8 : undefined,
      )
    }
    update()
    window.visualViewport?.addEventListener('resize', update)
    window.visualViewport?.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      window.visualViewport?.removeEventListener('resize', update)
      window.visualViewport?.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  async function addCustomItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const itemName = name.trim()
    const itemCategory = category.trim()
    if (
      adding ||
      !itemName ||
      !itemCategory ||
      duplicate ||
      items === undefined
    ) {
      return
    }

    setAdding(true)
    setError(undefined)
    setStatus(undefined)
    const timestamp = new Date().toISOString()
    const item: PantryItem = {
      id: createId(),
      name: itemName,
      category: itemCategory,
      status: 'in_stock',
      needsToBuy: true,
      bought: false,
      createdAt: timestamp,
      updatedAt: timestamp,
      deleted: false,
    }

    try {
      await pantry.upsert(item)
      setName('')
    } catch {
      setError(en.toBuy.addError)
    } finally {
      setAdding(false)
    }
  }

  async function copyList() {
    setError(undefined)
    setStatus(undefined)
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable.')
      }
      await navigator.clipboard.writeText(text)
      setStatus(en.toBuy.copySuccess)
    } catch {
      setError(en.toBuy.copyError)
    }
  }

  function downloadList() {
    setError(undefined)
    setStatus(undefined)
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `to-buy-${format(new Date(), 'yyyy-MM-dd')}.txt`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setStatus(en.toBuy.downloadSuccess)
    } catch {
      setError(en.toBuy.downloadError)
    }
  }

  async function shareList() {
    if (!navigator.share) {
      return
    }
    setError(undefined)
    setStatus(undefined)
    try {
      await navigator.share({ title: en.navigation.toBuy, text })
    } catch (reason) {
      if (reason instanceof Error && reason.name === 'AbortError') {
        return
      }
      setError(en.toBuy.shareError)
    }
  }

  async function markTickedAsRestocked() {
    setError(undefined)
    setStatus(undefined)
    let restocked = 0
    try {
      for (const item of tickedItems) {
        await pantry.upsert(markPantryItemRestocked(item))
        restocked += 1
      }
      setStatus(en.toBuy.restockSuccess(restocked))
    } catch {
      setError(en.toBuy.restockError)
    }
  }

  async function clearAllFlags() {
    if (!window.confirm(en.toBuy.clearConfirm)) {
      return
    }

    setError(undefined)
    setStatus(undefined)
    try {
      for (const item of listedItems) {
        await pantry.upsert(withNeedsToBuy(item, false))
      }
      setStatus(en.toBuy.clearSuccess)
    } catch {
      setError(en.toBuy.clearError)
    }
  }

  async function toggleBought(item: PantryItem, checked: boolean) {
    setError(undefined)
    try {
      await pantry.upsert(withBought(item, checked))
    } catch {
      setError(en.toBuy.saveError)
    }
  }

  return (
    <section aria-labelledby="to-buy-title" aria-busy={items === undefined}>
      <PageHeader
        id="to-buy-title"
        title={en.navigation.toBuy}
        actions={
          <>
            <button
              type="button"
              aria-label={en.toBuy.copy}
              title={en.toBuy.copy}
              disabled={listedItems.length === 0}
              onClick={() => void copyList()}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-lg font-semibold text-[#355d3d] disabled:opacity-50 min-[900px]:hidden"
            >
              <span aria-hidden="true">⧉</span>
            </button>
            <details className="relative min-[900px]:hidden">
              <summary
                aria-label={en.planner.actions}
                className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-xl font-semibold text-slate-700 [&::-webkit-details-marker]:hidden"
              >
                <span aria-hidden="true">⋯</span>
              </summary>
              <div
                role="group"
                aria-label={en.planner.actions}
                className="absolute right-0 z-30 mt-1 min-w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
              >
                <button
                  type="button"
                  disabled={listedItems.length === 0}
                  onClick={downloadList}
                  className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-slate-700"
                >
                  {en.toBuy.download}
                </button>
                {canShare && (
                  <button
                    type="button"
                    disabled={listedItems.length === 0}
                    onClick={() => void shareList()}
                    className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-slate-700"
                  >
                    {en.toBuy.share}
                  </button>
                )}
                <button
                  type="button"
                  disabled={tickedItems.length === 0}
                  onClick={() => void markTickedAsRestocked()}
                  className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-slate-700"
                >
                  {en.toBuy.restock}
                </button>
                <button
                  type="button"
                  disabled={listedItems.length === 0}
                  onClick={() => void clearAllFlags()}
                  className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-red-700"
                >
                  {en.toBuy.clearFlags}
                </button>
              </div>
            </details>
          </>
        }
      />

      <form
        onSubmit={(event) => void addCustomItem(event)}
        className="mt-2 grid grid-cols-[minmax(0,1fr)_64px_44px] items-center gap-1 min-[900px]:hidden"
      >
        <label>
          <span className="sr-only">{en.toBuy.itemName}</span>
          <input
            type="text"
            enterKeyHint="go"
            required
            value={name}
            placeholder="Add item..."
            onChange={(event) => setName(event.currentTarget.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-[16px] text-slate-900"
          />
        </label>
        <button
          type="button"
          onClick={() => setCategoryPickerOpen(true)}
          className="h-9 min-w-0 truncate rounded-full border border-slate-200 bg-white px-2 text-[13px] font-medium text-slate-700"
        >
          {category}
        </button>
        <button
          type="submit"
          aria-label={en.toBuy.addItem}
          disabled={
            adding ||
            items === undefined ||
            !name.trim() ||
            !category.trim() ||
            Boolean(duplicate)
          }
          className="grid size-11 place-items-center rounded-lg text-2xl font-semibold text-[#355d3d] disabled:opacity-50"
        >
          <span aria-hidden="true">+</span>
        </button>
        {duplicate && (
          <p role="alert" className="col-span-3 text-[13px] text-amber-800">
            {en.toBuy.duplicateName(name.trim())}
          </p>
        )}
      </form>

      <div className="hidden min-[900px]:block">
      <form
        onSubmit={(event) => void addCustomItem(event)}
        className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
      >
        <label>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.toBuy.itemName}
          </span>
          <input
            type="text"
            required
            value={name}
            placeholder={en.toBuy.itemNamePlaceholder}
            onChange={(event) => setName(event.currentTarget.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
        </label>

        <label>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            {en.toBuy.category}
          </span>
          <input
            type="text"
            required
            list="to-buy-category-suggestions"
            value={category}
            placeholder={en.toBuy.categoryPlaceholder}
            onChange={(event) => setCategory(event.currentTarget.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
          <datalist id="to-buy-category-suggestions">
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
          + {en.toBuy.addCustomItem}
        </button>

        {duplicate && (
          <p
            role="alert"
            className="text-sm font-medium text-amber-800 sm:col-span-3"
          >
            {en.toBuy.duplicateName(duplicate.name)}
          </p>
        )}
      </form>
      </div>

      <div className="mt-5 hidden flex-wrap gap-2 min-[900px]:flex">
        <button
          type="button"
          disabled={listedItems.length === 0}
          onClick={() => void copyList()}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {en.toBuy.copy}
        </button>
        <button
          type="button"
          disabled={listedItems.length === 0}
          onClick={downloadList}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {en.toBuy.download}
        </button>
        {canShare && (
          <button
            type="button"
            disabled={listedItems.length === 0}
            onClick={() => void shareList()}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {en.toBuy.share}
          </button>
        )}
        <button
          type="button"
          disabled={tickedItems.length === 0}
          onClick={() => void markTickedAsRestocked()}
          className="min-h-11 rounded-lg bg-[#eaf1e9] px-4 text-sm font-medium text-[#355d3d] hover:bg-[#dce9da] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {en.toBuy.restock}
        </button>
        <button
          type="button"
          disabled={listedItems.length === 0}
          onClick={() => void clearAllFlags()}
          className="min-h-11 rounded-lg px-4 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {en.toBuy.clearFlags}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      {status && (
        <p role="status" className="mt-4 text-sm text-[#355d3d]">
          {status}
        </p>
      )}
      <QueryNotice error={itemsQuery.error} onRetry={itemsQuery.refetch} />

      <div className="min-[900px]:hidden">
        {items === undefined ? (
          itemsQuery.error ? null : (
            <p role="status" className="mt-5 text-[13px] text-slate-500">
              {en.toBuy.loading}
            </p>
          )
        ) : listedItems.length === 0 ? (
          <p role="status" className="mt-5 text-center text-[13px] text-slate-600">
            {en.toBuy.emptyTitle}
          </p>
        ) : (
          <div
            role="group"
            aria-label={en.toBuy.listLabel}
            className="mt-2"
          >
            {groups.map(([groupCategory, groupItems]) => {
              const orderedItems = [
                ...groupItems.filter((item) => !item.bought),
                ...groupItems.filter((item) => item.bought),
              ]
              return (
                <section key={groupCategory} className="border-b border-slate-200">
                  <h2 className="flex min-h-[32px] items-center text-[13px] font-medium text-slate-600">
                    {groupCategory}
                  </h2>
                  <ul>
                    {orderedItems.map((item) => (
                      <li
                        key={item.id}
                        className={[
                          'grid min-h-[52px] grid-cols-[44px_minmax(0,1fr)] items-center border-t border-slate-100',
                          item.bought ? 'opacity-60' : '',
                        ].join(' ')}
                      >
                        <label className="grid size-11 place-items-center">
                          <span className="sr-only">
                            {en.toBuy.markBought(item.name)}
                          </span>
                          <input
                            type="checkbox"
                            checked={item.bought}
                            onChange={(event) =>
                              void toggleBought(
                                item,
                                event.currentTarget.checked,
                              )
                            }
                            className="size-5 accent-[#426d4c]"
                          />
                        </label>
                        <span className="min-w-0 pr-2">
                          <span
                            className={[
                              'block truncate text-[16px] font-medium text-slate-900',
                              item.bought ? 'line-through' : '',
                            ].join(' ')}
                          >
                            {item.name}
                          </span>
                          {item.quantityNote && (
                            <span
                              className={[
                                'mt-0.5 block truncate text-[13px] text-slate-500',
                                item.bought ? 'line-through' : '',
                              ].join(' ')}
                            >
                              {item.quantityNote}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        )}
      </div>

      <div className="hidden min-[900px]:block">
      {items === undefined ? (
        itemsQuery.error ? null : (
          <p role="status" className="mt-6 text-sm text-slate-500">
            {en.toBuy.loading}
          </p>
        )
      ) : listedItems.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white px-5 py-10 text-center text-sm text-slate-600">
          <span className="block font-medium text-slate-800">
            {en.toBuy.emptyTitle}
          </span>
          <span className="mt-1 block">{en.toBuy.emptyDescription}</span>
        </p>
      ) : (
        <div
          role="group"
          aria-label={en.toBuy.listLabel}
          className="mt-6 space-y-3"
        >
          {groups.map(([groupCategory, groupItems], index) => {
            const headingId = `to-buy-category-${index}`
            return (
              <section
                key={groupCategory}
                aria-labelledby={headingId}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <h2
                  id={headingId}
                  className="bg-[#f5f7f5] px-4 py-3 font-semibold text-slate-800"
                >
                  {groupCategory}
                </h2>
                <ul className="divide-y divide-slate-100 px-4">
                  {groupItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex min-h-14 items-center gap-3 py-2"
                    >
                      <input
                        type="checkbox"
                        checked={item.bought}
                        aria-label={en.toBuy.markBought(item.name)}
                        onChange={(event) =>
                          void toggleBought(item, event.currentTarget.checked)
                        }
                        className="size-5 shrink-0 accent-[#426d4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                      />
                      <span
                        className={[
                          'min-w-0 flex-1 text-sm text-slate-800',
                          item.bought
                            ? 'line-through text-slate-500'
                            : '',
                        ].join(' ')}
                      >
                        {item.name}
                      </span>
                      {item.quantityNote && (
                        <span className="text-sm text-slate-500">
                          {en.toBuy.quantity(item.quantityNote)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      )}
      </div>

      {tickedItems.length > 0 && (
        <div
          style={
            restockKeyboardBottom === undefined
              ? undefined
              : { bottom: `${restockKeyboardBottom}px` }
          }
          className="fixed bottom-[calc(var(--phone-bottom-nav-height)+env(safe-area-inset-bottom))] left-0 right-0 z-[30] border-t border-slate-200 bg-white/95 px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur min-[900px]:hidden"
        >
          <button
            type="button"
            onClick={() => void markTickedAsRestocked()}
            className="min-h-11 w-full rounded-lg bg-[#426d4c] px-4 text-[16px] font-semibold text-white"
          >
            {en.toBuy.restockCount(tickedItems.length)}
          </button>
        </div>
      )}

      <CategoryPickerSheet
        open={categoryPickerOpen}
        options={categoryOptions}
        value={category}
        onChoose={(selectedCategory) => {
          setCategory(selectedCategory)
          setCategoryPickerOpen(false)
        }}
        onClose={() => setCategoryPickerOpen(false)}
      />
    </section>
  )
}
