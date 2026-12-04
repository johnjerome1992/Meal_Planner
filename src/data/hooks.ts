import { useCallback, useEffect, useRef, useState } from 'react'
import { useHousehold } from '../features/household/AuthGate'
import type { Meal, PantryItem, PlanEntry, PlanType } from '../types/models'
import { db } from './dexie/db'
import { useRepositories } from './DataProvider'
import { changeBus, type ChangeTable } from './supabase/changeBus'

export interface RemoteQueryResult<T> {
  data: T | undefined
  loading: boolean
  error: unknown
  stale: boolean
  refetch: () => Promise<void>
}

export interface CachedFetchResult<T> {
  data: T | undefined
  error: unknown
  stale: boolean
}

export async function fetchWithCache<T>(
  fetcher: () => Promise<T>,
  readCache: () => Promise<T | undefined>,
  writeCache: (data: T) => Promise<void>,
  isOnline: () => boolean = () =>
    typeof navigator === 'undefined' || navigator.onLine,
): Promise<CachedFetchResult<T>> {
  let data: T
  try {
    data = await fetcher()
  } catch (fetchError) {
    try {
      const cachedData = await readCache()
      if (cachedData !== undefined) {
        return {
          data: cachedData,
          error: isOnline() ? fetchError : undefined,
          stale: true,
        }
      }

      return { data: undefined, error: fetchError, stale: false }
    } catch (cacheError) {
      return {
        data: undefined,
        error: new AggregateError(
          [fetchError, cacheError],
          'The online request and local cache both failed.',
        ),
        stale: false,
      }
    }
  }

  try {
    await writeCache(data)
    return { data, error: undefined, stale: false }
  } catch (cacheError) {
    return { data, error: cacheError, stale: false }
  }
}

interface QueryState<T> extends CachedFetchResult<T> {
  key: string
  loading: boolean
}

export function useRemoteQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  tables: readonly ChangeTable[],
): RemoteQueryResult<T> {
  const [state, setState] = useState<QueryState<T>>({
    key,
    data: undefined,
    loading: true,
    error: undefined,
    stale: false,
  })
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const requestId = useRef(0)
  const isMounted = useRef(false)
  const tableSignature = [...new Set(tables)].sort().join(',')

  const refetch = useCallback(async () => {
    const request = ++requestId.current
    setState((current) => ({
      key,
      data: current.key === key ? current.data : undefined,
      loading: current.key !== key || current.data === undefined,
      error: undefined,
      stale: current.key === key && current.data !== undefined,
    }))

    const result = await fetchWithCache(
      () => fetcherRef.current(),
      async () => {
        const record = await db.cache.get(key)
        return record ? (record.value as T) : undefined
      },
      async (data) => {
        await db.cache.put({
          key,
          value: data,
          savedAt: new Date().toISOString(),
        })
      },
    )

    if (isMounted.current && request === requestId.current) {
      setState({
        key,
        data: result.data,
        loading: false,
        error: result.error,
        stale: result.stale,
      })
    }
  }, [key])

  useEffect(() => {
    isMounted.current = true
    setState({
      key,
      data: undefined,
      loading: true,
      error: undefined,
      stale: false,
    })

    let debounceTimer: number | undefined
    const unsubscribe = tableSignature
      .split(',')
      .filter(Boolean)
      .map((table) =>
        changeBus.on(table as ChangeTable, () => {
          if (debounceTimer !== undefined) {
            window.clearTimeout(debounceTimer)
          }
          debounceTimer = window.setTimeout(() => {
            debounceTimer = undefined
            void refetch()
          }, 150)
        }),
      )

    void refetch()
    const request = requestId.current
    void db.cache
      .get(key)
      .then((record) => {
        if (
          isMounted.current &&
          request === requestId.current &&
          record
        ) {
          setState((current) =>
            current.key === key && current.data === undefined
              ? {
                  key,
                  data: record.value as T,
                  loading: false,
                  error: undefined,
                  stale: true,
                }
              : current,
          )
        }
      })
      .catch((cacheError: unknown) => {
        if (
          isMounted.current &&
          request === requestId.current
        ) {
          setState((current) =>
            current.key === key && current.data === undefined
              ? { ...current, loading: false, error: cacheError }
              : current,
          )
        }
      })

    return () => {
      isMounted.current = false
      if (debounceTimer !== undefined) {
        window.clearTimeout(debounceTimer)
      }
      unsubscribe.forEach((removeListener) => removeListener())
    }
  }, [key, refetch, tableSignature])

  if (state.key !== key) {
    return {
      data: undefined,
      loading: true,
      error: undefined,
      stale: false,
      refetch,
    }
  }

  return { ...state, refetch }
}

export function useMeals(): RemoteQueryResult<Meal[]> {
  const { meals } = useRepositories()
  const { household } = useHousehold()
  return useRemoteQuery(
    `household:${household?.id ?? 'none'}:meals`,
    () => meals.list(),
    ['meals'],
  )
}

export function usePantryItems(): RemoteQueryResult<PantryItem[]> {
  const { pantry } = useRepositories()
  const { household } = useHousehold()
  return useRemoteQuery(
    `household:${household?.id ?? 'none'}:pantry`,
    () => pantry.list(),
    ['pantry_items'],
  )
}

export function useWeekEntries(
  weekStart: string,
  plan: PlanType,
): RemoteQueryResult<PlanEntry[]> {
  const { plans } = useRepositories()
  const { household } = useHousehold()
  return useRemoteQuery(
    `household:${household?.id ?? 'none'}:week:${weekStart}:${plan}`,
    () => plans.getWeek(weekStart, plan),
    ['plan_entries'],
  )
}

export function useSettings() {
  const { settings } = useRepositories()
  const { household } = useHousehold()
  return useRemoteQuery(
    `household:${household?.id ?? 'none'}:settings`,
    () => settings.get(),
    ['household_settings'],
  )
}
