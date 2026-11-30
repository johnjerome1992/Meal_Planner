import { useLiveQuery } from 'dexie-react-hooks'
import { useRepositories } from './DataProvider'
import type { Meal, PantryItem, PlanEntry, PlanType } from '../types/models'

export function useMeals(): Meal[] | undefined {
  const { meals } = useRepositories()
  return useLiveQuery(() => meals.list(), [meals])
}

export function usePantryItems(): PantryItem[] | undefined {
  const { pantry } = useRepositories()
  return useLiveQuery(() => pantry.list(), [pantry])
}

export function useWeekEntries(
  weekStart: string,
  plan: PlanType,
): PlanEntry[] | undefined {
  const { plans } = useRepositories()
  return useLiveQuery(
    () => plans.getWeek(weekStart, plan),
    [plans, weekStart, plan],
  )
}
