import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  householdErrorMessage,
  leaveHousehold,
  rotateJoinCode,
} from '../../data/supabase/household'
import { formatJoinCode } from '../../lib/joinCode'
import { useHousehold } from './AuthGate'

function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/join/${formatJoinCode(code)}`
}

export function HouseholdSettings() {
  const { household, refreshHousehold, clearHousehold } = useHousehold()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    const handleOnline = () => setOnline(true)
    const handleOffline = () => setOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (!household) {
    return null
  }
  const activeHousehold = household

  async function copy(value: string, successMessage: string) {
    setError(undefined)
    setMessage(undefined)
    try {
      await navigator.clipboard.writeText(value)
      setMessage(successMessage)
    } catch {
      setError('The clipboard could not be accessed. Please copy it manually.')
    }
  }

  async function handleRotateCode() {
    if (
      busy ||
      !window.confirm(
        'The old code stops working. Devices already joined keep access. Generate a new code?',
      )
    ) {
      return
    }

    setBusy(true)
    setError(undefined)
    setMessage(undefined)
    try {
      await rotateJoinCode(activeHousehold.id)
      await refreshHousehold()
      setMessage('A new household code was generated.')
    } catch (cause: unknown) {
      setError(householdErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function handleLeave() {
    if (
      busy ||
      !window.confirm(
        `Leave ${activeHousehold.name}? This device will need an invite code to join again.`,
      )
    ) {
      return
    }

    setBusy(true)
    setError(undefined)
    setMessage(undefined)
    try {
      await leaveHousehold(activeHousehold.id)
      clearHousehold()
      navigate('/', { replace: true })
    } catch (cause: unknown) {
      setError(householdErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-slate-900">Household</h2>
      <dl className="mt-4 grid gap-4 text-sm">
        <div>
          <dt className="font-medium text-slate-700">Name</dt>
          <dd className="mt-1 text-slate-600">{activeHousehold.name}</dd>
        </div>
        <div>
          <dt className="font-medium text-slate-700">Join code</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-3">
            <span className="font-mono font-semibold tracking-wider text-slate-900">
              {formatJoinCode(activeHousehold.joinCode)}
            </span>
            <button
              type="button"
              onClick={() =>
                void copy(
                  formatJoinCode(activeHousehold.joinCode),
                  'Household code copied.',
                )
              }
              className="min-h-10 rounded-lg border border-slate-300 px-3 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Copy
            </button>
            <button
              type="button"
              onClick={() =>
                void copy(
                  inviteLink(activeHousehold.joinCode),
                  'Invite link copied.',
                )
              }
              className="min-h-10 rounded-lg border border-slate-300 px-3 font-semibold text-slate-700 hover:bg-slate-50"
            >
              Copy invite link
            </button>
          </dd>
        </div>
        <div>
          <dt className="font-medium text-slate-700">Connection</dt>
          <dd className="mt-1 text-slate-600">
            {online ? 'Online' : 'Offline'}
          </dd>
        </div>
      </dl>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRotateCode()}
          className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
        >
          Generate a new code
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleLeave()}
          className="min-h-11 rounded-lg border border-red-300 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
        >
          Leave this household
        </button>
      </div>

      {(error || message) && (
        <p
          role={error ? 'alert' : 'status'}
          className={`mt-4 text-sm font-medium ${error ? 'text-red-700' : 'text-[#355d3d]'}`}
        >
          {error ?? message}
        </p>
      )}
    </section>
  )
}
