import { useEffect, useState } from 'react'
import { PageTitle } from '../../components/PageTitle'
import { useRepositories } from '../../data/DataProvider'
import { useWeekEntries } from '../../data/hooks'
import type { MealSlot, PlanEntry, PlanType } from '../../types/models'
import {
  addWeeks,
  formatWeekRange,
  getWeekDays,
  getWeekStart,
  subtractWeeks,
} from '../../lib/dates'
import { en } from '../../i18n/en'
import { WeekGrid } from './WeekGrid'

const sampleEntries: Array<{
  dayOffset: number
  slot: MealSlot
  title: string
  details: string
}> = [
  {
    dayOffset: 0,
    slot: 'breakfast',
    title: en.planner.sampleMeals.breakfast,
    details: en.planner.sampleMeals.breakfastDetails,
  },
  {
    dayOffset: 2,
    slot: 'lunch',
    title: en.planner.sampleMeals.lunch,
    details: en.planner.sampleMeals.lunchDetails,
  },
  {
    dayOffset: 4,
    slot: 'dinner',
    title: en.planner.sampleMeals.dinner,
    details: en.planner.sampleMeals.dinnerDetails,
  },
]

function getPlanLabel(plan: PlanType): string {
  return plan === 'adults' ? en.planner.adults : en.planner.daughter
}

export function PlannerPage() {
  const { plans, settings } = useRepositories()
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('adults')
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(1)
  const [locale, setLocale] = useState('en')
  const [weekStart, setWeekStart] = useState(() =>
    getWeekStart(new Date(), 1),
  )
  const [settingsReady, setSettingsReady] = useState(false)
  const [savingPlan, setSavingPlan] = useState(false)
  const [settingsError, setSettingsError] = useState<string>()
  const [addingSamples, setAddingSamples] = useState(false)
  const [sampleMessage, setSampleMessage] = useState<string>()
  const [sampleMessageIsError, setSampleMessageIsError] = useState(false)
  const entries = useWeekEntries(weekStart, selectedPlan)

  useEffect(() => {
    let active = true

    void settings
      .get()
      .then((appSettings) => {
        if (!active) {
          return
        }
        setSelectedPlan(appSettings.lastActivePlan)
        setWeekStartsOn(appSettings.weekStartsOn)
        setLocale(appSettings.locale)
        setWeekStart(getWeekStart(new Date(), appSettings.weekStartsOn))
        setSettingsReady(true)
      })
      .catch(() => {
        if (active) {
          setSettingsError(en.planner.settingsLoadError)
          setSettingsReady(true)
        }
      })

    return () => {
      active = false
    }
  }, [settings])

  const weekLabel = formatWeekRange(weekStart, locale)
  const planLabel = getPlanLabel(selectedPlan)
  const today = new Date()
  const currentWeekStart = getWeekStart(today, weekStartsOn)
  const showSundayHint =
    today.getDay() === 0 &&
    weekStartsOn === 1 &&
    weekStart === currentWeekStart

  async function selectPlan(plan: PlanType) {
    if (plan === selectedPlan || savingPlan) {
      return
    }

    setSavingPlan(true)
    setSettingsError(undefined)
    try {
      await settings.update({ lastActivePlan: plan })
      setSelectedPlan(plan)
    } catch {
      setSettingsError(en.planner.settingsSaveError)
    } finally {
      setSavingPlan(false)
    }
  }

  function chooseDate(date: string) {
    if (date) {
      setWeekStart(getWeekStart(date, weekStartsOn))
    }
  }

  async function insertSampleEntries() {
    if (!entries || addingSamples) {
      return
    }

    setSampleMessage(undefined)
    const days = getWeekDays(weekStart)
    const occupiedCells = new Set(
      entries.map((entry) => `${entry.date}|${entry.slot}`),
    )
    const missingEntries = sampleEntries.filter(
      ({ dayOffset, slot }) =>
        !occupiedCells.has(`${days[dayOffset]}|${slot}`),
    )

    if (missingEntries.length === 0) {
      setSampleMessage(en.planner.sampleEntriesAlreadyPresent)
      setSampleMessageIsError(false)
      return
    }

    setAddingSamples(true)
    try {
      const timestamp = new Date().toISOString()
      const entriesToInsert: PlanEntry[] = missingEntries.map(
        ({ dayOffset, ...sample }) => ({
          id: globalThis.crypto.randomUUID(),
          weekStart,
          date: days[dayOffset],
          plan: selectedPlan,
          slot: sample.slot,
          title: sample.title,
          details: sample.details,
          createdAt: timestamp,
          updatedAt: timestamp,
          deleted: false,
        }),
      )
      await Promise.all(entriesToInsert.map((entry) => plans.upsertEntry(entry)))
      setSampleMessage(en.planner.sampleEntriesAdded)
      setSampleMessageIsError(false)
    } catch {
      setSampleMessage(en.planner.sampleEntriesError)
      setSampleMessageIsError(true)
    } finally {
      setAddingSamples(false)
    }
  }

  return (
    <section aria-labelledby="planner-title" aria-busy={!settingsReady}>
      <PageTitle id="planner-title" title={en.navigation.planner} />

      <div className="mt-6 flex flex-col gap-4">
        <div
          role="group"
          aria-label={en.planner.planSwitchLabel}
          className="inline-flex w-fit rounded-xl border border-slate-200 bg-white p-1"
        >
          {(['adults', 'daughter'] as const).map((plan) => (
            <button
              key={plan}
              type="button"
              aria-pressed={selectedPlan === plan}
              disabled={!settingsReady || savingPlan}
              onClick={() => void selectPlan(plan)}
              className={[
                'min-h-11 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60',
                selectedPlan !== plan
                  ? 'text-slate-600 hover:bg-slate-50'
                  : plan === 'adults'
                    ? 'bg-[#eaf1e9] text-[#355d3d]'
                    : 'bg-[#f1edf6] text-[#594873]',
              ].join(' ')}
            >
              {getPlanLabel(plan)}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 sm:flex sm:flex-1 sm:gap-2">
            <button
              type="button"
              disabled={!settingsReady}
              onClick={() => setWeekStart(subtractWeeks(weekStart))}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60 sm:px-3"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="size-4"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m15 18-6-6 6-6" />
              </svg>
              {en.planner.previousWeek}
            </button>

            <p
              aria-live="polite"
              className="min-w-0 text-center text-sm font-semibold text-slate-800 sm:order-2 sm:flex-1 sm:text-base"
            >
              {weekLabel}
            </p>

            <button
              type="button"
              disabled={!settingsReady}
              onClick={() => setWeekStart(addWeeks(weekStart))}
              className="inline-flex min-h-11 items-center justify-end gap-1 rounded-lg px-2 text-sm font-medium text-slate-700 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60 sm:order-3 sm:px-3"
            >
              {en.planner.nextWeek}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="size-4"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 18 6-6-6-6" />
              </svg>
            </button>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={!settingsReady}
              onClick={() => setWeekStart(getWeekStart(new Date(), weekStartsOn))}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
            >
              {en.planner.today}
            </button>
            <label>
              <span className="sr-only">{en.planner.datePickerLabel}</span>
              <input
                type="date"
                aria-label={en.planner.datePickerLabel}
                value={weekStart}
                disabled={!settingsReady}
                onChange={(event) => chooseDate(event.currentTarget.value)}
                className="min-h-11 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
              />
            </label>
          </div>
        </div>
      </div>

      {settingsError && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {settingsError}
        </p>
      )}

      {showSundayHint && (
        <aside
          role="status"
          className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d8e5d7] bg-[#eef4ed] px-4 py-3 text-sm text-[#355d3d]"
        >
          <span>{en.planner.sundayHint}</span>
          <button
            type="button"
            onClick={() => setWeekStart(addWeeks(weekStart))}
            className="min-h-11 rounded-lg px-3 font-semibold hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            {en.planner.sundayHintAction}
          </button>
        </aside>
      )}

      <p
        aria-label={en.planner.selectedPlanAndWeek}
        className="mt-8 border-t border-slate-200 pt-5 text-sm text-slate-600"
      >
        <span className="font-semibold text-slate-900">{planLabel}</span>
        <span aria-hidden="true" className="px-2 text-slate-400">
          {' · '}
        </span>
        {weekLabel}
      </p>

      {import.meta.env.DEV && (
        <div className="mt-4 hidden items-center gap-3 min-[900px]:flex">
          <button
            type="button"
            disabled={!entries || addingSamples}
            onClick={() => void insertSampleEntries()}
            className="min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
          >
            {en.planner.addSampleEntries}
          </button>
          {sampleMessage && (
            <p
              role={sampleMessageIsError ? 'alert' : 'status'}
              className={
                sampleMessageIsError
                  ? 'text-sm text-red-700'
                  : 'text-sm text-slate-600'
              }
            >
              {sampleMessage}
            </p>
          )}
        </div>
      )}

      <WeekGrid
        weekStart={weekStart}
        locale={locale}
        entries={entries ?? []}
      />
    </section>
  )
}
