import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { Session } from '@supabase/supabase-js'
import { ensureSession } from '../../data/supabase/auth'
import { getTurnstileToken } from '../../data/supabase/turnstile'
import { en } from '../../i18n/en'

const AuthContext = createContext<Session | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>()
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true

    void ensureSession(getTurnstileToken)
      .then((currentSession) => {
        if (active) {
          setSession(currentSession)
          setError(undefined)
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          const message =
            cause instanceof Error &&
            cause.message.includes('VITE_TURNSTILE_SITE_KEY')
              ? en.auth.turnstileNotConfigured
              : en.auth.signInFailed
          setError(message)
        }
      })

    return () => {
      active = false
    }
  }, [attempt])

  if (session) {
    return (
      <AuthContext.Provider value={session}>{children}</AuthContext.Provider>
    )
  }

  if (error) {
    return (
      <main className="grid min-h-[100dvh] place-items-center px-4 py-10">
        <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">
            We couldn&apos;t sign you in
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {en.auth.signInHelp}
          </p>
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
          <button
            type="button"
            onClick={() => {
              setError(undefined)
              setAttempt((currentAttempt) => currentAttempt + 1)
            }}
            className="mt-5 min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            {en.auth.retry}
          </button>
        </section>
      </main>
    )
  }

  return (
    <main
      role="status"
      aria-live="polite"
      className="grid min-h-[100dvh] place-items-center px-4 py-10"
    >
      <p className="text-sm font-medium text-slate-700">
        Connecting to Meal Planner...
      </p>
    </main>
  )
}

export function useAuthSession(): Session {
  const session = useContext(AuthContext)
  if (!session) {
    throw new Error('useAuthSession must be used within an AuthProvider.')
  }
  return session
}
