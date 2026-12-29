import { useEffect, useState, type ChangeEvent } from 'react'
import packageInfo from '../../../package.json'
import { PageHeader } from '../../components/PageHeader'
import { useRepositories } from '../../data/DataProvider'
import { useSettings } from '../../data/hooks'
import { HouseholdSettings } from '../household/HouseholdSettings'
import { exportBackup, importBackup, type ImportMode } from '../../data/backup'
import { en } from '../../i18n/en'

export function SettingsPage() {
  const repositories = useRepositories()
  const { settings } = repositories
  const settingsQuery = useSettings()
  const [weekStartsOn, setWeekStartsOn] = useState<0 | 1>()
  const [settingsReady, setSettingsReady] = useState(false)
  const [savingWeekStart, setSavingWeekStart] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [importConfirmOpen, setImportConfirmOpen] = useState(false)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()
  const busy = savingWeekStart || exporting || importing

  useEffect(() => {
    if (settingsQuery.data) {
      setError(undefined)
      setWeekStartsOn(settingsQuery.data.weekStartsOn)
      setSettingsReady(true)
    }
  }, [settingsQuery.data, settingsQuery.error])

  async function saveWeekStart(value: 0 | 1) {
    if (weekStartsOn === undefined || value === weekStartsOn || busy) {
      return
    }

    const previousValue = weekStartsOn
    setWeekStartsOn(value)
    setSavingWeekStart(true)
    setError(undefined)
    setMessage(undefined)
    try {
      await settings.update({ weekStartsOn: value })
      setMessage(en.settings.weekStartSaved)
    } catch {
      setWeekStartsOn(previousValue)
      setError(en.settings.weekStartSaveError)
    } finally {
      setSavingWeekStart(false)
    }
  }

  async function handleExport() {
    if (busy) {
      return
    }

    setExporting(true)
    setError(undefined)
    setMessage(undefined)
    try {
      const backup = await exportBackup(repositories)
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'family-meal-planner-backup.json'
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setMessage(en.settings.exportSuccess)
    } catch {
      setError(en.settings.exportError)
    } finally {
      setExporting(false)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setSelectedFile(event.currentTarget.files?.[0] ?? null)
    setError(undefined)
    setMessage(undefined)
    event.currentTarget.value = ''
  }

  async function handleImport(mode: ImportMode) {
    if (!selectedFile || importing) {
      return
    }

    setImporting(true)
    setError(undefined)
    setMessage(undefined)
    try {
      const contents = await selectedFile.text()
      const importedSettings = await importBackup(contents, mode, repositories)
      setWeekStartsOn(importedSettings.weekStartsOn)
      await settingsQuery.refetch()
      setSelectedFile(null)
      setImportConfirmOpen(false)
      setMessage(
        mode === 'replace'
          ? en.settings.importReplaceSuccess
          : en.settings.importMergeSuccess,
      )
    } catch {
      setError(en.settings.importError)
    } finally {
      setImporting(false)
    }
  }

  function cancelImport() {
    if (!importing) {
      setImportConfirmOpen(false)
    }
  }

  return (
    <section aria-labelledby="settings-title">
      <PageHeader id="settings-title" title={en.navigation.settings} />

      <div className="mt-6 max-w-3xl space-y-5">
        {!settingsQuery.data && settingsQuery.loading && (
          <p role="status" className="text-sm text-slate-500">
            {en.settings.loading}
          </p>
        )}
        {settingsQuery.error !== undefined && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <span>{en.settings.loadError}</span>
            <button
              type="button"
              onClick={() => void settingsQuery.refetch()}
              className="min-h-11 rounded-lg px-3 font-semibold hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              {en.data.retry}
            </button>
          </div>
        )}
        <HouseholdSettings />

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            {en.settings.weekStartTitle}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {en.settings.weekStartDescription}
          </p>
          <div
            role="group"
            aria-label={en.settings.weekStartLabel}
            className="mt-4 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            {([
              { value: 1, label: en.settings.monday },
              { value: 0, label: en.settings.sunday },
            ] as const).map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={weekStartsOn === value}
                disabled={!settingsReady || busy}
                onClick={() => void saveWeekStart(value)}
                className={[
                  'min-h-11 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60',
                  weekStartsOn === value
                    ? 'bg-white text-[#355d3d] shadow-sm'
                    : 'text-slate-600 hover:bg-white',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            {en.settings.backupTitle}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {en.settings.backupDescription}
          </p>

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExport()}
              className="min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
            >
              {exporting ? en.settings.exporting : en.settings.exportButton}
            </button>

            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#426d4c]">
              <span>{en.settings.chooseBackupFile}</span>
              <input
                type="file"
                accept="application/json,.json"
                aria-label={en.settings.chooseBackupFile}
                disabled={busy}
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              disabled={!selectedFile || busy}
              onClick={() => {
                setError(undefined)
                setImportConfirmOpen(true)
              }}
              className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {en.settings.importButton}
            </button>
          </div>

          {selectedFile && (
            <p className="mt-3 text-sm text-slate-600">
              {en.settings.selectedFile(selectedFile.name)}
            </p>
          )}
        </section>

        {error && !importConfirmOpen && (
          <p role="alert" className="text-sm font-medium text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="text-sm text-[#355d3d]">
            {message}
          </p>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            {en.settings.aboutTitle}
          </h2>
          <p className="mt-2 text-sm text-slate-700">
            <span className="font-medium">{en.settings.appVersion}: </span>
            {packageInfo.version}
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {en.settings.installHint}
          </p>
        </section>
      </div>

      {importConfirmOpen && selectedFile && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/35 p-0 sm:items-center sm:p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              cancelImport()
            }
          }}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="import-title"
            aria-describedby="import-description"
            className="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6"
          >
            <h2 id="import-title" className="text-lg font-semibold text-slate-900">
              {en.settings.importTitle}
            </h2>
            <p
              id="import-description"
              className="mt-2 break-words text-sm leading-6 text-slate-600"
            >
              {en.settings.importConfirmation(selectedFile.name)}
            </p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600">
              <li>{en.settings.replaceDescription}</li>
              <li>{en.settings.mergeDescription}</li>
            </ul>
            {error && (
              <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                {error}
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={cancelImport}
                className="min-h-11 rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
              >
                {en.settings.cancel}
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImport('merge')}
                className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:opacity-60"
              >
                {importing ? en.settings.importing : en.settings.merge}
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImport('replace')}
                className="min-h-11 rounded-lg bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
              >
                {importing ? en.settings.importing : en.settings.replace}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
