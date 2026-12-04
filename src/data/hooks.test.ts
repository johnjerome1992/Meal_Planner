import { describe, expect, it, vi } from 'vitest'
import { fetchWithCache } from './hooks'

describe('fetchWithCache', () => {
  it('serves cached data as stale when an offline fetch fails', async () => {
    const cachedData = [{ id: 'meal-1' }]
    const fetcher = vi.fn(async () => {
      throw new Error('network unavailable')
    })
    const readCache = vi.fn(async () => cachedData)
    const writeCache = vi.fn(async () => undefined)

    const result = await fetchWithCache(
      fetcher,
      readCache,
      writeCache,
      () => false,
    )

    expect(result).toEqual({
      data: cachedData,
      error: undefined,
      stale: true,
    })
    expect(fetcher).toHaveBeenCalledOnce()
    expect(readCache).toHaveBeenCalledOnce()
    expect(writeCache).not.toHaveBeenCalled()
  })

  it('stores successful online fetches in the cache', async () => {
    const fetchedData = [{ id: 'meal-2' }]
    const fetcher = vi.fn(async () => fetchedData)
    const readCache = vi.fn(async () => undefined)
    const writeCache = vi.fn(async () => undefined)

    const result = await fetchWithCache(
      fetcher,
      readCache,
      writeCache,
      () => true,
    )

    expect(result).toEqual({
      data: fetchedData,
      error: undefined,
      stale: false,
    })
    expect(writeCache).toHaveBeenCalledWith(fetchedData)
  })
})
