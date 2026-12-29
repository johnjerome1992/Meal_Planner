import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { Outlet } from 'react-router-dom'
import { useAuthSession } from './AuthProvider'
import { getMyHousehold, type Household } from '../../data/supabase/household'
import { clearHouseholdCache } from '../../data/supabase/cache'
import {
  isNetworkFailure,
  setNetworkUnavailable,
} from '../../data/supabase/offline'

const ACTIVE_HOUSEHOLD_KEY = 'meal-planner.active-household-id'
const CACHED_HOUSEHOLD_KEY = 'meal-planner.cached-household'

interface HouseholdContextValue {
  household: Household | null
  activateHousehold: (householdId: string) => Promise<void>
  refreshHousehold: () => Promise<void>
  clearHousehold: () => void
}

const HouseholdContext = createContext<HouseholdContextValue | undefined>(
  undefined,
)

function isHousehold(value: unknown): value is Household {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const candidate = value as Partial<Household>
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.joinCode === 'string' &&
    typeof candidate.settings === 'object' &&
    candidate.settings !== null &&
    (candidate.settings.weekStartsOn === 0 ||
      candidate.settings.weekStartsOn === 1) &&
    typeof candidate.settings.locale === 'string'
  )
}

function getCachedHousehold(householdId: string | null): Household | null {
  if (!householdId) {
    return null
  }

  const serialized = window.localStorage.getItem(CACHED_HOUSEHOLD_KEY)
  if (!serialized) {
    return null
  }

  let cached: unknown
  try {
    cached = JSON.parse(serialized)
  } catch {
    window.localStorage.removeItem(CACHED_HOUSEHOLD_KEY)
    return null
  }

  return isHousehold(cached) && cached.id === householdId ? cached : null
}

export function AuthGate({ children }: { children: ReactNode }) {
  const session = useAuthSession()
  const [household, setHousehold] = useState<Household | null>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  const refreshHousehold = useCallback(async () => {
    const preferredId = window.localStorage.getItem(ACTIVE_HOUSEHOLD_KEY)
    let currentHousehold: Household | null
    try {
      currentHousehold = await getMyHousehold(session.user.id, preferredId)
      setNetworkUnavailable(false)
    } catch (cause: unknown) {
      const cachedHousehold = getCachedHousehold(preferredId)
      const networkUnavailable =
        !navigator.onLine || isNetworkFailure(cause)
      if (networkUnavailable) {
        setNetworkUnavailable(true)
      }
      if (cachedHousehold && networkUnavailable) {
        setHousehold(cachedHousehold)
        return
      }
      throw cause
    }

    if (currentHousehold) {
      window.localStorage.setItem(ACTIVE_HOUSEHOLD_KEY, currentHousehold.id)
      window.localStorage.setItem(
        CACHED_HOUSEHOLD_KEY,
        JSON.stringify(currentHousehold),
      )
    } else {
      window.localStorage.removeItem(ACTIVE_HOUSEHOLD_KEY)
      window.localStorage.removeItem(CACHED_HOUSEHOLD_KEY)
      if (preferredId) {
        await clearHouseholdCache(preferredId)
      }
    }

    setHousehold(currentHousehold)
  }, [session.user.id])

  const activateHousehold = useCallback(
    async (householdId: string) => {
      const currentHousehold = await getMyHousehold(
        session.user.id,
        householdId,
      )
      setNetworkUnavailable(false)

      if (!currentHousehold || currentHousehold.id !== householdId) {
        throw new Error('You are no longer a member of that household.')
      }

      window.localStorage.setItem(ACTIVE_HOUSEHOLD_KEY, householdId)
      window.localStorage.setItem(
        CACHED_HOUSEHOLD_KEY,
        JSON.stringify(currentHousehold),
      )
      setHousehold(currentHousehold)
      setError(undefined)
    },
    [session.user.id],
  )

  const clearHousehold = useCallback(async () => {
    const householdId =
      window.localStorage.getItem(ACTIVE_HOUSEHOLD_KEY) ?? household?.id
    window.localStorage.removeItem(ACTIVE_HOUSEHOLD_KEY)
    window.localStorage.removeItem(CACHED_HOUSEHOLD_KEY)
    setHousehold(null)
    if (householdId) {
      await clearHouseholdCache(householdId)
    }
  }, [household?.id])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(undefined)

    void refreshHousehold()
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'Your household could not be loaded.',
          )
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [attempt, refreshHousehold])

  if (loading) {
    return (
      <main
        role="status"
        aria-live="polite"
        className="grid min-h-[100dvh] place-items-center px-4 py-10"
      >
        <p className="text-sm font-medium text-slate-700">
          Checking your household...
        </p>
      </main>
    )
  }

  if (error) {
    return (
      <main className="grid min-h-[100dvh] place-items-center px-4 py-10">
        <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">
            Your household couldn&apos;t be loaded
          </h1>
          <p role="alert" className="mt-3 break-words text-sm text-red-700">
            {error}
          </p>
          <button
            type="button"
            onClick={() => setAttempt((currentAttempt) => currentAttempt + 1)}
            className="mt-5 min-h-11 rounded-lg bg-[#426d4c] px-4 text-sm font-semibold text-white hover:bg-[#355d3d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            Retry
          </button>
        </section>
      </main>
    )
  }

  return (
    <HouseholdContext.Provider
      value={{
        household: household ?? null,
        activateHousehold,
        refreshHousehold,
        clearHousehold,
      }}
    >
      {children}
    </HouseholdContext.Provider>
  )
}

export function HouseholdGate({ fallback }: { fallback: ReactNode }) {
  const { household } = useHousehold()
  return household ? <Outlet /> : fallback
}

export function useHousehold(): HouseholdContextValue {
  const context = useContext(HouseholdContext)
  if (!context) {
    throw new Error('useHousehold must be used within an AuthGate.')
  }
  return context
}
