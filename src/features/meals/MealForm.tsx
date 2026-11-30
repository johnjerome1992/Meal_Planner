import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Meal, MealSlot, PlanType } from '../../types/models'
import { en } from '../../i18n/en'
import { mealSlots } from '../planner/mealSlots'

function isMealCategory(value: string): value is MealSlot | 'any' {
  return value === 'any' || mealSlots.some((item) => item.slot === value)
}

export function MealForm({
  meal,
  existingMeals,
  onCancel,
  onSave,
}: {
  meal?: Meal
  existingMeals: Meal[]
  onCancel: () => void
  onSave: (meal: Meal) => Promise<void>
}) {
  const [name, setName] = useState(meal?.name ?? '')
  const [notes, setNotes] = useState(meal?.notes ?? '')
  const [category, setCategory] = useState<MealSlot | 'any'>(
    meal?.category ?? 'any',
  )
  const [suitableFor, setSuitableFor] = useState<PlanType[]>(
    meal?.suitableFor ?? ['adults', 'daughter'],
  )
  const [favorite, setFavorite] = useState(meal?.favorite ?? false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const trimmedName = name.trim()
  const duplicate = existingMeals.find(
    (candidate) =>
      candidate.id !== meal?.id &&
      candidate.name.toLowerCase() === trimmedName.toLowerCase(),
  )

  function toggleSuitableFor(plan: PlanType) {
    setSuitableFor((current) =>
      current.includes(plan)
        ? current.filter((value) => value !== plan)
        : [...current, plan],
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !trimmedName || duplicate) {
      return
    }

    setSaving(true)
    setError(undefined)
    const timestamp = new Date().toISOString()
    try {
      await onSave({
        id: meal?.id ?? globalThis.crypto.randomUUID(),
        name: trimmedName,
        notes: notes.trim() || undefined,
        category,
        suitableFor,
        favorite,
        ingredientIds: meal?.ingredientIds ?? [],
        lastUsedAt: meal?.lastUsedAt,
        useCount: meal?.useCount ?? 0,
        createdAt: meal?.createdAt ?? timestamp,
        updatedAt: timestamp,
        deleted: false,
      })
    } catch {
      setError(en.meals.saveError)
      setSaving(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  const title = meal ? en.meals.editMeal : en.meals.newMeal

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/35 p-0 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onCancel()
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="meal-form-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6"
      >
        <h2
          id="meal-form-title"
          className="text-xl font-semibold text-slate-900"
        >
          {title}
        </h2>
        <form className="mt-5 space-y-4" onSubmit={handleSubmit} onKeyDown={handleKeyDown}>
          <div>
            <label
              htmlFor="meal-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {en.meals.name}
            </label>
            <input
              id="meal-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
            {duplicate && (
              <p role="alert" className="mt-1.5 text-sm font-medium text-amber-800">
                {en.meals.duplicateName(duplicate.name)}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="meal-notes"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {en.meals.notes}
            </label>
            <textarea
              id="meal-notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.currentTarget.value)}
              className="w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
          </div>

          <div>
            <label
              htmlFor="meal-category"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {en.meals.category}
            </label>
            <select
              id="meal-category"
              value={category}
              onChange={(event) => {
                const value = event.currentTarget.value
                if (isMealCategory(value)) {
                  setCategory(value)
                }
              }}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            >
              <option value="any">{en.meals.anyCategory}</option>
              {mealSlots.map(({ slot, label }) => (
                <option key={slot} value={slot}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-slate-700">
              {en.meals.suitableFor}
            </legend>
            <div className="flex flex-wrap gap-4">
              {(['adults', 'daughter'] as const).map((plan) => (
                <label key={plan} className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={suitableFor.includes(plan)}
                    onChange={() => toggleSuitableFor(plan)}
                    className="size-4 accent-[#426d4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                  />
                  {plan === 'adults' ? en.meals.adults : en.meals.daughter}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={favorite}
              onChange={(event) => setFavorite(event.currentTarget.checked)}
              className="size-4 accent-[#426d4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
            />
            {en.meals.favoriteToggle}
          </label>

          {error && (
            <p role="alert" className="text-sm font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="min-h-11 rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
            >
              {en.meals.cancel}
            </button>
            <button
              type="submit"
              disabled={saving || !trimmedName || Boolean(duplicate)}
              className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {en.meals.save}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  )
}
