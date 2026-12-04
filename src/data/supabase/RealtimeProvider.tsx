import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { useHousehold } from '../../features/household/AuthGate'
import { changeBus, type ChangeTable } from './changeBus'
import { getSupabaseClient } from './client'

export type ConnectionStatus = 'live' | 'reconnecting' | 'offline'

const realtimeTables: ChangeTable[] = [
  'meals',
  'pantry_items',
  'plan_entries',
  'household_settings',
]

const ConnectionStatusContext = createContext<ConnectionStatus>('reconnecting')

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { household } = useHousehold()
  const householdId = household?.id
  const [status, setStatus] = useState<ConnectionStatus>('reconnecting')

  useEffect(() => {
    if (!householdId) {
      return
    }

    const supabase = getSupabaseClient()
    let channel: ReturnType<typeof supabase.channel> | undefined
    let retryTimer: number | undefined
    let connected = false
    let disposed = false

    function emitAllTables() {
      realtimeTables.forEach((table) => changeBus.emit(table))
    }

    function scheduleRetry() {
      if (retryTimer === undefined && navigator.onLine) {
        retryTimer = window.setTimeout(() => {
          retryTimer = undefined
          subscribe()
        }, 2000)
      }
    }

    function subscribe() {
      if (disposed || !navigator.onLine) {
        setStatus('offline')
        return
      }

      if (channel) {
        void supabase.removeChannel(channel)
      }
      connected = false
      setStatus('reconnecting')

      const nextChannel = supabase.channel(`household-${householdId}`)
      channel = nextChannel

      realtimeTables.forEach((table) => {
        nextChannel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table,
            filter: `household_id=eq.${householdId}`,
          },
          () => changeBus.emit(table),
        )
      })

      nextChannel.subscribe((subscriptionStatus) => {
        if (disposed || channel !== nextChannel) {
          return
        }

        if (subscriptionStatus === 'SUBSCRIBED') {
          connected = true
          if (retryTimer !== undefined) {
            window.clearTimeout(retryTimer)
            retryTimer = undefined
          }
          setStatus('live')
        } else if (
          subscriptionStatus === 'CHANNEL_ERROR' ||
          subscriptionStatus === 'TIMED_OUT' ||
          subscriptionStatus === 'CLOSED'
        ) {
          connected = false
          setStatus(navigator.onLine ? 'reconnecting' : 'offline')
          scheduleRetry()
        }
      })
    }

    function handleOnline() {
      setStatus('reconnecting')
      emitAllTables()
      subscribe()
    }

    function handleOffline() {
      connected = false
      setStatus('offline')
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        emitAllTables()
        if (!connected) {
          subscribe()
        }
      }
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    subscribe()

    return () => {
      disposed = true
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer)
      }
      if (channel) {
        void supabase.removeChannel(channel)
      }
    }
  }, [householdId])

  return (
    <ConnectionStatusContext.Provider value={status}>
      {children}
    </ConnectionStatusContext.Provider>
  )
}

export function useConnectionStatus(): ConnectionStatus {
  return useContext(ConnectionStatusContext)
}
