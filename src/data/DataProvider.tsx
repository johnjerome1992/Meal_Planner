import { createContext, useContext, type ReactNode } from 'react'
import type { Repositories } from './repositories'
import { DexieMealRepository } from './dexie/mealRepo'
import { DexiePantryRepository } from './dexie/pantryRepo'
import { DexiePlanRepository } from './dexie/planRepo'
import { DexieSettingsRepository } from './dexie/settingsRepo'

const defaultRepositories: Repositories = {
  meals: new DexieMealRepository(),
  pantry: new DexiePantryRepository(),
  plans: new DexiePlanRepository(),
  settings: new DexieSettingsRepository(),
}

const RepositoriesContext = createContext<Repositories | undefined>(undefined)

export function DataProvider({
  children,
  repositories = defaultRepositories,
}: {
  children: ReactNode
  repositories?: Repositories
}) {
  return (
    <RepositoriesContext.Provider value={repositories}>
      {children}
    </RepositoriesContext.Provider>
  )
}

export function useRepositories(): Repositories {
  const repositories = useContext(RepositoriesContext)
  if (!repositories) {
    throw new Error('useRepositories must be used within a DataProvider.')
  }
  return repositories
}
