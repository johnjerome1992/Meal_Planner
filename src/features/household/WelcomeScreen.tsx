import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  createHousehold,
  householdErrorMessage,
  joinHousehold,
} from '../../data/supabase/household'
import {
  formatJoinCode,
  isValidJoinCode,
  normalizeJoinCode,
} from '../../lib/joinCode'
import { useHousehold } from './AuthGate'

interface WelcomeScreenProps {
  initialCode?: string
  initialError?: string
}

interface CreatedHousehold {
  id: string
  joinCode: string
}

function inviteLink(code: string): string {
  return `${window.location.origin}${window.location.pathname}#/join/${formatJoinCode(code)}`
}

export function WelcomeScreen({
  initialCode = '',
  initialError,
}: WelcomeScreenProps) {
  const navigate = useNavigate()
  const { activateHousehold } = useHousehold()
  const [name, setName] = useState('Our household')
  const [code, setCode] = useState(initialCode)
  const [created, setCreated] = useState<CreatedHousehold>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)
  const [message, setMessage] = useState<string>()

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(undefined)
    setMessage(undefined)
    try {
      setCreated(await createHousehold(name))
    } catch (cause: unknown) {
      setError(householdErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedCode = normalizeJoinCode(code)
    if (!isValidJoinCode(normalizedCode)) {
      setError('Enter a 12-character household code.')
      return
    }

    setBusy(true)
    setError(undefined)
    setMessage(undefined)
    try {
      const householdId = await joinHousehold(normalizedCode)
      await activateHousehold(householdId)
      navigate('/', { replace: true })
    } catch (cause: unknown) {
      setError(householdErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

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

  async function handleShare() {
    if (!created || !navigator.share) {
      return
    }

    setError(undefined)
    setMessage(undefined)
    try {
      await navigator.share({
        title: 'Join our Family Meal Planner household',
        text: `Use this code to join our household: ${formatJoinCode(created.joinCode)}`,
        url: inviteLink(created.joinCode),
      })
    } catch (cause: unknown) {
      if (cause instanceof Error && cause.name === 'AbortError') {
        return
      }
      setError('The invite could not be shared.')
    }
  }

  async function continueToHousehold() {
    if (!created) {
      return
    }

    setBusy(true)
    setError(undefined)
    try {
      await activateHousehold(created.id)
      navigate('/', { replace: true })
    } catch (cause: unknown) {
      setError(householdErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto grid min-h-[100dvh] w-full max-w-3xl content-center gap-5 px-4 py-10">
      <header className="text-center">
        <h1 className="text-2xl font-semibold text-slate-900">
          Welcome to Family Meal Planner
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Create a household or join one with an invite code.
        </p>
      </header>

      <div className="grid gap-5 sm:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Create a new household
          </h2>
          {created ? (
            <div className="mt-4 space-y-4">
              <p className="text-sm leading-6 text-slate-600">
                Keep this code somewhere safe. Anyone with it can join your
                household.
              </p>
              <p className="rounded-lg bg-slate-50 p-3 text-center font-mono text-lg font-semibold tracking-wider text-slate-900">
                {formatJoinCode(created.joinCode)}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void copy(
                      formatJoinCode(created.joinCode),
                      'Household code copied.',
                    )
                  }
                  className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Copy code
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void copy(inviteLink(created.joinCode), 'Invite link copied.')
                  }
                  className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Copy invite link
                </button>
                {typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Share
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void continueToHousehold()}
                className="min-h-11 w-full rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] disabled:opacity-60"
              >
                Continue
              </button>
            </div>
          ) : (
            <form className="mt-4 space-y-4" onSubmit={handleCreate}>
              <label className="block text-sm font-medium text-slate-700">
                Household name
                <input
                  value={name}
                  onChange={(event) => setName(event.currentTarget.value)}
                  maxLength={80}
                  className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="min-h-11 w-full rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] disabled:opacity-60"
              >
                {busy ? 'Creating…' : 'Create household'}
              </button>
            </form>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-semibold text-slate-900">
            Join with a code
          </h2>
          <form className="mt-4 space-y-4" onSubmit={handleJoin}>
            <label className="block text-sm font-medium text-slate-700">
              Household code
              <input
                value={code}
                onChange={(event) => setCode(event.currentTarget.value)}
                autoComplete="off"
                autoCapitalize="characters"
                aria-describedby="household-code-help"
                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 px-3 font-mono text-base uppercase"
              />
            </label>
            <p id="household-code-help" className="text-xs leading-5 text-slate-500">
              Enter the 12-character code. Dashes and spaces are optional.
            </p>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 w-full rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {busy ? 'Joining…' : 'Join household'}
            </button>
          </form>
        </section>
      </div>

      {(error || message) && (
        <p
          role={error ? 'alert' : 'status'}
          className={`text-sm font-medium ${error ? 'text-red-700' : 'text-[#355d3d]'}`}
        >
          {error ?? message}
        </p>
      )}
    </main>
  )
}
