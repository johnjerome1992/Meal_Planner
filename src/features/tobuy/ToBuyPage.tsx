import { useMemo, useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { PageTitle } from '../../components/PageTitle'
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

export function ToBuyPage() {
  const { pantry } = useRepositories()
  const itemsQuery = usePantryItems()
  const items = itemsQuery.data
  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>(en.pantry.otherCategory)
  const [error, setError] = useState<string>()
  const [status, setStatus] = useState<string>()
  const [adding, setAdding] = useState(false)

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
      <PageTitle id="to-buy-title" title={en.navigation.toBuy} />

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

      <div className="mt-5 flex flex-wrap gap-2">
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
    </section>
  )
}
