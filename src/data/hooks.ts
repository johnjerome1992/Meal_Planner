import { useLiveQuery } from 'dexie-react-hooks'
import { useRepositories } from './DataProvider'
import type { PlanEntry, PlanType } from '../types/models'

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
