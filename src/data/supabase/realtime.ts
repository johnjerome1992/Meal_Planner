import { changeBus, type ChangeTable } from './changeBus'
import { getSupabaseClient } from './client'
import { setNetworkUnavailable } from './offline'

export type ConnectionStatus = 'live' | 'reconnecting' | 'offline'

const tables: ChangeTable[] = [
  'meals',
  'pantry_items',
  'plan_entries',
  'household_settings',
]

export function subscribe(
  householdId: string,
  onStatusChange: (status: ConnectionStatus) => void,
): () => void {
  const supabase = getSupabaseClient()
  let channel: ReturnType<typeof supabase.channel> | undefined
  let retryTimer: number | undefined
  let connected = false
  let connecting = false
  let disposed = false

  function emitAllTables() {
    tables.forEach((table) => changeBus.emit(table))
  }

  function scheduleRetry() {
    if (retryTimer === undefined && navigator.onLine) {
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined
        connect()
      }, 2000)
    }
  }

  function connect() {
    if (disposed) {
      return
    }
    if (!navigator.onLine) {
      onStatusChange('offline')
      return
    }
    if (connected || connecting) {
      return
    }

    if (channel) {
      void supabase.removeChannel(channel)
    }
    onStatusChange('reconnecting')
    connecting = true

    const nextChannel = supabase.channel(`household-${householdId}`)
    channel = nextChannel

    tables.forEach((table) => {
      nextChannel.on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          filter: `household_id=eq.${householdId}`,
        },
        (payload) =>
          changeBus.emit(table, {
            source: 'remote',
            newRecord: payload.new,
            oldRecord: payload.old,
          }),
      )
    })

    nextChannel.subscribe((subscriptionStatus) => {
      if (disposed || channel !== nextChannel) {
        return
      }

      if (subscriptionStatus === 'SUBSCRIBED') {
        connecting = false
        if (!navigator.onLine) {
          connected = false
          setNetworkUnavailable(true)
          onStatusChange('offline')
          return
        }
        setNetworkUnavailable(false)
        connected = true
        if (retryTimer !== undefined) {
          window.clearTimeout(retryTimer)
          retryTimer = undefined
        }
        onStatusChange('live')
      } else if (
        subscriptionStatus === 'CHANNEL_ERROR' ||
        subscriptionStatus === 'TIMED_OUT' ||
        subscriptionStatus === 'CLOSED'
      ) {
        connected = false
        connecting = false
        onStatusChange(navigator.onLine ? 'reconnecting' : 'offline')
        scheduleRetry()
      }
    })
  }

  function handleOnline() {
    setNetworkUnavailable(false)
    emitAllTables()
    connect()
  }

  function handleOffline() {
    connected = false
    connecting = false
    setNetworkUnavailable(true)
    onStatusChange('offline')
  }

  function handleVisibilityChange() {
    if (document.visibilityState === 'visible') {
      emitAllTables()
      connect()
    }
  }

  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  connect()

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
}
