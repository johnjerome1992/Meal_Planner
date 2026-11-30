import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { useRepositories } from '../../data/DataProvider'
import type { MealSlot, PlanEntry, PlanType } from '../../types/models'
import { en } from '../../i18n/en'

type PopoverAnchor = {
  bottom: number
  left: number
}

export function CellEditor({
  date,
  weekStart,
  plan,
  slot,
  entry,
  anchor,
  onCancel,
  onSaved,
  onCleared,
}: {
  date: string
  weekStart: string
  plan: PlanType
  slot: MealSlot
  entry?: PlanEntry
  anchor: PopoverAnchor
  onCancel: () => void
  onSaved: () => void
  onCleared: (entry: PlanEntry) => void
}) {
  const { plans } = useRepositories()
  const [title, setTitle] = useState(entry?.title ?? '')
  const [details, setDetails] = useState(entry?.details ?? '')
  const [error, setError] = useState<string>()
  const [saving, setSaving] = useState(false)

  const top = Math.max(
    8,
    Math.min(anchor.bottom + 8, window.innerHeight - 360),
  )
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - 376))

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  function handleFieldKeyDown(
    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void save()
    }
  }

  async function save() {
    if (saving) {
      return
    }

    const mealName = title.trim()
    if (!mealName) {
      setError(en.editor.mealNameRequired)
      return
    }

    setSaving(true)
    setError(undefined)
    const timestamp = new Date().toISOString()
    try {
      await plans.upsertEntry({
        id: entry?.id ?? globalThis.crypto.randomUUID(),
        weekStart,
        date,
        plan,
        slot,
        title: mealName,
        details: details.trim() || undefined,
        createdAt: entry?.createdAt ?? timestamp,
        updatedAt: timestamp,
        deleted: false,
      })
      onSaved()
    } catch {
      setError(en.editor.saveError)
      setSaving(false)
    }
  }

  async function clear() {
    if (!entry || saving) {
      return
    }

    setSaving(true)
    setError(undefined)
    try {
      await plans.removeEntry(entry.id)
      onCleared(entry)
    } catch {
      setError(en.editor.clearError)
      setSaving(false)
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-labelledby="cell-editor-title"
      className="fixed z-50 w-[min(22rem,calc(100vw-1rem))] rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
      style={{ top, left }}
    >
      <h2 id="cell-editor-title" className="text-lg font-semibold text-slate-900">
        {entry ? en.editor.editTitle : en.editor.addTitle}
      </h2>
      <form
        className="mt-4 space-y-4"
        onSubmit={handleSubmit}
        onKeyDown={handleKeyDown}
      >
        <div>
          <label
            htmlFor="cell-meal-name"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            {en.editor.mealName}
          </label>
          <input
            id="cell-meal-name"
            type="text"
            autoComplete="off"
            autoFocus
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            onKeyDown={handleFieldKeyDown}
            className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
        </div>

        <div>
          <label
            htmlFor="cell-meal-details"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            {en.editor.details}
          </label>
          <textarea
            id="cell-meal-details"
            rows={3}
            value={details}
            onChange={(event) => setDetails(event.currentTarget.value)}
            onKeyDown={handleFieldKeyDown}
            className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          />
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            disabled={!entry || saving}
            onClick={() => void clear()}
            className="min-h-11 rounded-lg px-3 text-sm font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {en.editor.clear}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
          >
            {en.editor.cancel}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
          >
            {en.editor.save}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
