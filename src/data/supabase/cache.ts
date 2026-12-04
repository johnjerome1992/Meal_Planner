import { db } from '../dexie/db'
import { isNetworkFailure, setNetworkUnavailable } from './offline'

export interface CachedFetchResult<T> {
  data: T | undefined
  error: unknown
  stale: boolean
}

export async function getCachedValue<T>(key: string): Promise<T | undefined> {
  const record = await db.cache.get(key)
  return record ? (record.value as T) : undefined
}

export async function setCachedValue<T>(key: string, value: T): Promise<void> {
  await db.cache.put({
    key,
    value,
    savedAt: new Date().toISOString(),
  })
}

export async function clearHouseholdCache(
  householdId: string,
): Promise<void> {
  await db.cache
    .where('key')
    .startsWith(`household:${householdId}:`)
    .delete()
}

export async function fetchWithCache<T>(
  fetcher: () => Promise<T>,
  readCache: () => Promise<T | undefined>,
  writeCache: (data: T) => Promise<void>,
  isOnline: () => boolean = () =>
    typeof navigator === 'undefined' || navigator.onLine !== false,
): Promise<CachedFetchResult<T>> {
  let data: T
  try {
    data = await fetcher()
    setNetworkUnavailable(false)
  } catch (fetchError) {
    const networkUnavailable = !isOnline() || isNetworkFailure(fetchError)
    if (networkUnavailable) {
      setNetworkUnavailable(true)
    }

    try {
      const cachedData = await readCache()
      if (cachedData !== undefined) {
        return {
          data: cachedData,
          error: networkUnavailable ? undefined : fetchError,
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
