import { useCallback, useEffect, useRef, useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { QueryNotice } from '../../components/QueryNotice'
import { useRepositories } from '../../data/DataProvider'
import { useSettings, useWeekEntries } from '../../data/hooks'
import type { PlanEntry, PlanType } from '../../types/models'
import {
  addWeeks,
  formatWeekRange,
  getWeekStart,
  subtractWeeks,
} from '../../lib/dates'
import { en } from '../../i18n/en'
import { assertOnline } from '../../data/supabase/offline'
import { DayView } from './DayView'
import { PrintView, type PrintablePlan } from './PrintView'
import { WeekGrid } from './WeekGrid'
import { WeekUndoToast } from './WeekUndoToast'

type PrintSelection = PlanType | 'both'

function getPlanLabel(plan: PlanType): string {
  return plan === 'adults' ? en.planner.adults : en.planner.daughter
}

export function PlannerPage() {
  const { settings, plans } = useRepositories()
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('adults')
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>(1)
  const [locale, setLocale] = useState('en')
  const [weekStart, setWeekStart] = useState(() =>
    getWeekStart(new Date(), 1),
  )
  const [settingsReady, setSettingsReady] = useState(false)
  const [savingPlan, setSavingPlan] = useState(false)
  const [settingsError, setSettingsError] = useState<string>()
  const [actionError, setActionError] = useState<string>()
  const [actionMessage, setActionMessage] = useState<string>()
  const [actionBusy, setActionBusy] = useState(false)
  const [printOptionsOpen, setPrintOptionsOpen] = useState(false)
  const [copyChoiceOpen, setCopyChoiceOpen] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [clearedEntries, setClearedEntries] = useState<PlanEntry[] | null>(null)
  const [printRequest, setPrintRequest] = useState<{
    plans: PrintablePlan[]
    weekStart: string
    weekLabel: string
  } | null>(null)
  const actionsMenuRef = useRef<HTMLDetailsElement | null>(null)
  const phoneActionsMenuRef = useRef<HTMLDetailsElement | null>(null)
  const phoneDateInputRef = useRef<HTMLInputElement | null>(null)
  const settingsInitialized = useRef(false)
  const settingsQuery = useSettings()
  const entriesQuery = useWeekEntries(weekStart, selectedPlan)
  const entries = entriesQuery.data
  const dismissClearedEntries = useCallback(() => {
    setClearedEntries(null)
  }, [])

  useEffect(() => {
    const appSettings = settingsQuery.data
    if (!appSettings) {
      return
    }

    setSettingsError(undefined)
    setSelectedPlan(appSettings.lastActivePlan)
    setWeekStartsOn(appSettings.weekStartsOn)
    setLocale(appSettings.locale)
    if (!settingsInitialized.current) {
      setWeekStart(getWeekStart(new Date(), appSettings.weekStartsOn))
      settingsInitialized.current = true
    }
    setSettingsReady(true)
  }, [settingsQuery.data, settingsQuery.error])

  const weekLabel = formatWeekRange(weekStart, locale)
  const planLabel = getPlanLabel(selectedPlan)
  const today = new Date()
  const currentWeekStart = getWeekStart(today, weekStartsOn)
  const showSundayHint =
    today.getDay() === 0 &&
    weekStartsOn === 1 &&
    weekStart === currentWeekStart

  const handleAfterPrint = useCallback(() => {
    setPrintRequest(null)
  }, [])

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

  const closeActionsMenu = useCallback(() => {
    setPrintOptionsOpen(false)
    if (actionsMenuRef.current) {
      actionsMenuRef.current.open = false
    }
    if (phoneActionsMenuRef.current) {
      phoneActionsMenuRef.current.open = false
    }
  }, [])

  useEffect(() => {
    const closeOnOutsideInteraction = (event: Event) => {
      const desktopMenu = actionsMenuRef.current
      const phoneMenu = phoneActionsMenuRef.current
      const outsideDesktop =
        desktopMenu?.open &&
        event.target instanceof Node &&
        !desktopMenu.contains(event.target)
      const outsidePhone =
        phoneMenu?.open &&
        event.target instanceof Node &&
        !phoneMenu.contains(event.target)
      if (outsideDesktop || outsidePhone) {
        closeActionsMenu()
      }
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        (actionsMenuRef.current?.open || phoneActionsMenuRef.current?.open)
      ) {
        closeActionsMenu()
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideInteraction)
    document.addEventListener('focusin', closeOnOutsideInteraction)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideInteraction)
      document.removeEventListener('focusin', closeOnOutsideInteraction)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [closeActionsMenu])

  async function copyLastWeek() {
    closeActionsMenu()
    if (actionBusy || entries === undefined) {
      return
    }

    setActionError(undefined)
    setActionMessage(undefined)
    setActionBusy(true)
    const previousWeekStart = subtractWeeks(weekStart)
    try {
      assertOnline()
      const previousEntries = await plans.getWeek(
        previousWeekStart,
        selectedPlan,
      )
      if (previousEntries.length === 0) {
        setActionMessage(en.planner.noPreviousWeekEntries)
        return
      }

      if (entries.length > 0) {
        setCopyChoiceOpen(true)
        return
      }

      await plans.copyWeek(
        previousWeekStart,
        weekStart,
        selectedPlan,
        'replace',
      )
      setActionMessage(en.planner.copyWeekSuccess)
    } catch {
      setActionError(en.planner.copyWeekError)
    } finally {
      setActionBusy(false)
    }
  }

  async function applyCopyWeek(mode: 'replace' | 'fill_empty') {
    if (actionBusy) {
      return
    }

    setActionError(undefined)
    setActionMessage(undefined)
    setActionBusy(true)
    try {
      await plans.copyWeek(
        subtractWeeks(weekStart),
        weekStart,
        selectedPlan,
        mode,
      )
      setCopyChoiceOpen(false)
      setActionMessage(en.planner.copyWeekSuccess)
    } catch {
      setActionError(en.planner.copyWeekError)
    } finally {
      setActionBusy(false)
    }
  }

  function requestClearWeek() {
    closeActionsMenu()
    if (entries?.length) {
      setActionError(undefined)
      setActionMessage(undefined)
      setClearConfirmOpen(true)
    }
  }

  async function confirmClearWeek() {
    if (actionBusy) {
      return
    }

    setActionError(undefined)
    setActionMessage(undefined)
    setActionBusy(true)
    try {
      const removedEntries = await plans.clearWeek(weekStart, selectedPlan)
      setClearConfirmOpen(false)
      if (removedEntries.length > 0) {
        setClearedEntries(removedEntries)
      } else {
        setActionMessage(en.planner.noEntriesToClear)
      }
    } catch {
      setActionError(en.planner.clearWeekError)
    } finally {
      setActionBusy(false)
    }
  }

  const printWeek = useCallback(
    async (selection: PrintSelection) => {
      closeActionsMenu()
      if (actionBusy) {
        return
      }

      setActionError(undefined)
      setActionMessage(undefined)
      setActionBusy(true)
      const requestedWeekStart = weekStart
      const requestedWeekLabel = weekLabel
      const requestedPlans: PlanType[] =
        selection === 'both' ? ['adults', 'daughter'] : [selection]

      try {
        const printablePlans = await Promise.all(
          requestedPlans.map(async (plan) => ({
            plan,
            entries: await plans.getWeek(requestedWeekStart, plan),
          })),
        )
        setPrintRequest({
          plans: printablePlans,
          weekStart: requestedWeekStart,
          weekLabel: requestedWeekLabel,
        })
      } catch {
        setActionError(en.planner.printError)
      } finally {
        setActionBusy(false)
      }
    },
    [actionBusy, closeActionsMenu, plans, selectedPlan, weekLabel, weekStart],
  )

  useEffect(() => {
    function handlePrintShortcut(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== 'p'
      ) {
        return
      }

      event.preventDefault()
      if (!settingsReady || actionBusy || printRequest) {
        return
      }
      void printWeek(selectedPlan)
    }

    document.addEventListener('keydown', handlePrintShortcut)
    return () => document.removeEventListener('keydown', handlePrintShortcut)
  }, [actionBusy, printRequest, printWeek, selectedPlan, settingsReady])

  function chooseDate(date: string) {
    if (date) {
      setWeekStart(getWeekStart(date, weekStartsOn))
    }
  }

  return (
    <section
      className="planner-page"
      data-printing={printRequest ? 'true' : undefined}
      aria-labelledby="planner-title"
      aria-busy={!settingsReady}
    >
      <PageHeader id="planner-title" title={en.navigation.planner} />

      <div className="mt-2 flex flex-col gap-2 min-[900px]:hidden">
        <div className="grid grid-cols-[minmax(0,1fr)_44px] items-center gap-2">
          <div
            role="group"
            aria-label={en.planner.planSwitchLabel}
            className="grid h-11 grid-cols-2 rounded-lg border border-slate-200 bg-white p-1"
          >
            {(['adults', 'daughter'] as const).map((plan) => (
              <button
                key={plan}
                type="button"
                aria-pressed={selectedPlan === plan}
                disabled={!settingsReady || savingPlan}
                onClick={() => void selectPlan(plan)}
                className={[
                  'min-h-9 rounded-md text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60',
                  selectedPlan === plan
                    ? plan === 'adults'
                      ? 'bg-[#eaf1e9] text-[#355d3d]'
                      : 'bg-[#f1edf6] text-[#594873]'
                    : 'text-slate-600',
                ].join(' ')}
              >
                {getPlanLabel(plan)}
              </button>
            ))}
          </div>

          <details
            ref={phoneActionsMenuRef}
            className="relative"
            onToggle={(event) => {
              if (!event.currentTarget.open) setPrintOptionsOpen(false)
            }}
          >
            <summary
              aria-label={en.planner.actions}
              className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-slate-200 bg-white text-xl font-semibold text-slate-700 [&::-webkit-details-marker]:hidden"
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
                disabled={!settingsReady || entries === undefined || actionBusy}
                onClick={() => void copyLastWeek()}
                className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-slate-700"
              >
                {en.planner.copyLastWeek}
              </button>
              <button
                type="button"
                disabled={!settingsReady || entries === undefined || entries.length === 0 || actionBusy}
                onClick={requestClearWeek}
                className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-red-700"
              >
                {en.planner.clearWeek}
              </button>
              <button
                type="button"
                aria-expanded={printOptionsOpen}
                onClick={() => setPrintOptionsOpen((open) => !open)}
                className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-slate-700"
              >
                {en.planner.print} / Save as PDF
              </button>
              {printOptionsOpen && (
                <div className="ml-2 border-l border-slate-200 pl-2">
                  {(['adults', 'daughter', 'both'] as const).map((selection) => (
                    <button
                      key={selection}
                      type="button"
                      disabled={!settingsReady || actionBusy}
                      onClick={() => void printWeek(selection)}
                      className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-slate-700"
                    >
                      {selection === 'both'
                        ? en.planner.both
                        : getPlanLabel(selection)}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                disabled={!settingsReady}
                onClick={() => {
                  setWeekStart(currentWeekStart)
                  closeActionsMenu()
                }}
                className="min-h-11 w-full rounded-lg px-3 text-left text-[16px] text-slate-700"
              >
                {en.planner.today}
              </button>
            </div>
          </details>
        </div>

        <div className="grid h-11 grid-cols-[44px_minmax(0,1fr)_44px] items-center">
          <button
            type="button"
            disabled={!settingsReady}
            aria-label={en.planner.previousWeek}
            onClick={() => setWeekStart(subtractWeeks(weekStart))}
            className="grid size-11 place-items-center rounded-lg text-xl text-slate-700"
          >
            <span aria-hidden="true">‹</span>
          </button>
          <button
            type="button"
            disabled={!settingsReady}
            onClick={() => {
              const input = phoneDateInputRef.current
              if (input?.showPicker) input.showPicker()
              else input?.click()
            }}
            className="min-h-11 truncate px-1 text-center text-[13px] font-semibold text-slate-800"
          >
            {weekLabel}
          </button>
          <button
            type="button"
            disabled={!settingsReady}
            aria-label={
              weekStart !== currentWeekStart
                ? en.planner.today
                : en.planner.nextWeek
            }
            onClick={() =>
              weekStart !== currentWeekStart
                ? setWeekStart(currentWeekStart)
                : setWeekStart(addWeeks(weekStart))
            }
            className="grid size-11 place-items-center rounded-lg text-[12px] font-semibold text-slate-700"
          >
            <span aria-hidden="true">
              {weekStart !== currentWeekStart ? en.planner.today : '›'}
            </span>
          </button>
          <input
            ref={phoneDateInputRef}
            type="date"
            aria-label={en.planner.datePickerLabel}
            value={weekStart}
            onChange={(event) => chooseDate(event.currentTarget.value)}
            className="sr-only"
            tabIndex={-1}
          />
        </div>
      </div>

      <div className="hidden min-[900px]:mt-6 min-[900px]:flex min-[900px]:flex-col min-[900px]:gap-4">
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

          <div className="flex flex-wrap items-center justify-end gap-2">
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
            <details
              ref={actionsMenuRef}
              className="relative"
              onToggle={(event) => {
                if (!event.currentTarget.open) {
                  setPrintOptionsOpen(false)
                }
              }}
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] [&::-webkit-details-marker]:hidden">
                {en.planner.actions}
              </summary>
              <div
                role="group"
                aria-label={en.planner.actions}
                className="absolute right-0 z-30 mt-1 min-w-56 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
              >
                <button
                  type="button"
                  disabled={
                    !settingsReady ||
                    entries === undefined ||
                    actionBusy
                  }
                  onClick={() => void copyLastWeek()}
                  className="min-h-11 w-full rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-50"
                >
                  {en.planner.copyLastWeek}
                </button>
                <button
                  type="button"
                  disabled={
                    !settingsReady ||
                    entries === undefined ||
                    entries.length === 0 ||
                    actionBusy
                  }
                  onClick={requestClearWeek}
                  className="min-h-11 w-full rounded-lg px-3 text-left text-sm text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {en.planner.clearWeek}
                </button>
                <button
                  type="button"
                  aria-expanded={printOptionsOpen}
                  aria-controls="planner-print-options"
                  onClick={() => setPrintOptionsOpen((open) => !open)}
                  className="min-h-11 w-full rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
                >
                  {en.planner.print}
                </button>
                {printOptionsOpen && (
                  <div
                    id="planner-print-options"
                    role="group"
                    aria-label={en.planner.printOptions}
                    className="ml-2 border-l border-slate-200 pl-2"
                  >
                    {(['adults', 'daughter', 'both'] as const).map(
                      (selection) => (
                        <button
                          key={selection}
                          type="button"
                          disabled={!settingsReady || actionBusy}
                          onClick={() => void printWeek(selection)}
                          className="min-h-11 w-full rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-50"
                        >
                          {selection === 'both'
                            ? en.planner.both
                            : getPlanLabel(selection)}
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>
            </details>
          </div>
        </div>
      </div>

      {actionError && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {actionError}
        </p>
      )}
      {actionMessage && (
        <p role="status" className="mt-4 text-sm text-[#355d3d]">
          {actionMessage}
        </p>
      )}

      {settingsError && (
        <p role="alert" className="mt-4 text-sm font-medium text-red-700">
          {settingsError}
        </p>
      )}
      {!settingsQuery.data && settingsQuery.loading && (
        <p role="status" className="mt-4 text-sm text-slate-500">
          {en.settings.loading}
        </p>
      )}
      <QueryNotice
        error={settingsQuery.error}
        onRetry={settingsQuery.refetch}
      />
      {entries !== undefined && (
        <QueryNotice error={entriesQuery.error} onRetry={entriesQuery.refetch} />
      )}

      {showSundayHint && (
        <aside
          role="status"
          className="mt-6 hidden flex-wrap items-center justify-between gap-2 rounded-xl border border-[#d8e5d7] bg-[#eef4ed] px-4 py-3 text-sm text-[#355d3d] min-[900px]:flex"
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
        className="mt-8 hidden border-t border-slate-200 pt-5 text-sm text-slate-600 min-[900px]:block"
      >
        <span className="font-semibold text-slate-900">{planLabel}</span>
        <span aria-hidden="true" className="px-2 text-slate-400">
          {' · '}
        </span>
        {weekLabel}
      </p>

      {entries === undefined ? (
        entriesQuery.error ? (
          <QueryNotice
            error={entriesQuery.error}
            onRetry={entriesQuery.refetch}
          />
        ) : (
          <p role="status" className="mt-6 text-sm text-slate-500">
            Loading this week&apos;s plan…
          </p>
        )
      ) : (
        <>
          <DayView
            weekStart={weekStart}
            plan={selectedPlan}
            locale={locale}
            entries={entries}
            isEmptyWeek={entries.length === 0}
          />
          <WeekGrid
            weekStart={weekStart}
            plan={selectedPlan}
            locale={locale}
            entries={entries}
            isEmptyWeek={entries.length === 0}
          />
        </>
      )}

      {copyChoiceOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/35 p-0 sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !actionBusy) {
              setCopyChoiceOpen(false)
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="copy-week-title"
            aria-describedby="copy-week-description"
            className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6"
          >
            <h2
              id="copy-week-title"
              className="text-lg font-semibold text-slate-900"
            >
              {en.planner.copyWeekTitle}
            </h2>
            <p
              id="copy-week-description"
              className="mt-2 text-sm leading-6 text-slate-600"
            >
              {en.planner.copyWeekChoice}
            </p>
            {actionError && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                {actionError}
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setCopyChoiceOpen(false)}
                className="min-h-11 rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
              >
                {en.planner.cancel}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void applyCopyWeek('fill_empty')}
                className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
              >
                {en.planner.fillEmptyCells}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void applyCopyWeek('replace')}
                className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
              >
                {en.planner.replace}
              </button>
            </div>
          </section>
        </div>
      )}

      {clearConfirmOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/35 p-0 sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget && !actionBusy) {
              setClearConfirmOpen(false)
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="clear-week-title"
            aria-describedby="clear-week-description"
            className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6"
          >
            <h2
              id="clear-week-title"
              className="text-lg font-semibold text-slate-900"
            >
              {en.planner.clearWeekTitle}
            </h2>
            <p
              id="clear-week-description"
              className="mt-2 text-sm leading-6 text-slate-600"
            >
              {en.planner.clearWeekConfirmation(weekLabel, planLabel)}
            </p>
            {actionError && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                {actionError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setClearConfirmOpen(false)}
                className="min-h-11 rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
              >
                {en.planner.cancel}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void confirmClearWeek()}
                className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
              >
                {en.planner.clearWeek}
              </button>
            </div>
          </section>
        </div>
      )}

      {clearedEntries && clearedEntries.length > 0 && (
        <WeekUndoToast
          key={clearedEntries.map((entry) => entry.id).join(',')}
          entries={clearedEntries}
          onDismiss={dismissClearedEntries}
        />
      )}
      {printRequest && (
        <PrintView
          plans={printRequest.plans}
          weekStart={printRequest.weekStart}
          weekLabel={printRequest.weekLabel}
          locale={locale}
          onAfterPrint={handleAfterPrint}
        />
      )}
    </section>
  )
}
