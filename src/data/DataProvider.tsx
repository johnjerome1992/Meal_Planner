import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useHousehold } from '../features/household/AuthGate'
import type { Repositories } from './repositories'
import { SupabaseMealRepository } from './supabase/mealRepo'
import { SupabasePantryRepository } from './supabase/pantryRepo'
import { SupabasePlanRepository } from './supabase/planRepo'
import { SupabaseSettingsRepository } from './supabase/settingsRepo'
import { RealtimeProvider } from './supabase/RealtimeProvider'

const RepositoriesContext = createContext<Repositories | undefined>(undefined)

export function DataProvider({
  children,
  repositories,
}: {
  children: ReactNode
  repositories?: Repositories
}) {
  const { household } = useHousehold()
  const supabaseRepositories = useMemo<Repositories | undefined>(() => {
    if (!household) {
      return undefined
    }

    return {
      meals: new SupabaseMealRepository(household.id),
      pantry: new SupabasePantryRepository(household.id),
      plans: new SupabasePlanRepository(household.id),
      settings: new SupabaseSettingsRepository(household.id),
    }
  }, [household?.id])
  const activeRepositories = repositories ?? supabaseRepositories

  if (!activeRepositories) {
    throw new Error('DataProvider requires an active household.')
  }

  return (
    <RealtimeProvider>
      <RepositoriesContext.Provider value={activeRepositories}>
        {children}
      </RepositoriesContext.Provider>
    </RealtimeProvider>
  )
}

export function useRepositories(): Repositories {
  const repositories = useContext(RepositoriesContext)
  if (!repositories) {
    throw new Error('useRepositories must be used within a DataProvider.')
  }
  return repositories
}
