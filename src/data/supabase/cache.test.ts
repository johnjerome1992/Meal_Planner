import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchWithCache } from './cache'
import { setNetworkUnavailable } from './offline'

describe('fetchWithCache', () => {
  afterEach(() => setNetworkUnavailable(false))

  it('serves cached data as stale when the browser is offline', async () => {
    const cachedData = [{ id: 'meal-1' }]
    const fetcher = vi.fn(async () => {
      throw new Error('request failed')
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

  it('serves cached data for an unreachable network while online is reported', async () => {
    const cachedData = [{ id: 'meal-2' }]
    const fetcher = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })

    const result = await fetchWithCache(
      fetcher,
      async () => cachedData,
      async () => undefined,
      () => true,
    )

    expect(result).toEqual({
      data: cachedData,
      error: undefined,
      stale: true,
    })
  })

  it('keeps non-network fetch errors visible when serving stale data', async () => {
    const fetchError = new Error('The server rejected the request.')
    const result = await fetchWithCache(
      async () => {
        throw fetchError
      },
      async () => [{ id: 'meal-3' }],
      async () => undefined,
      () => true,
    )

    expect(result).toEqual({
      data: [{ id: 'meal-3' }],
      error: fetchError,
      stale: true,
    })
  })

  it('stores successful online fetches in the cache', async () => {
    const fetchedData = [{ id: 'meal-4' }]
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
