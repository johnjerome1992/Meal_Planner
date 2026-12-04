import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { useHousehold } from '../../features/household/AuthGate'
import {
  subscribe,
  type ConnectionStatus,
} from './realtime'

const ConnectionStatusContext =
  createContext<ConnectionStatus>('reconnecting')

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { household } = useHousehold()
  const householdId = household?.id
  const [status, setStatus] = useState<ConnectionStatus>('reconnecting')

  useEffect(() => {
    if (!householdId) {
      return
    }

    return subscribe(householdId, setStatus)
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
