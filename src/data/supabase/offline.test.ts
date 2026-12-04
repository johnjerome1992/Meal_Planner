import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertOnline, OfflineError } from './offline'

describe('assertOnline', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('throws OfflineError when the browser is offline', () => {
    vi.stubGlobal('navigator', { onLine: false })

    expect(() => assertOnline()).toThrow(OfflineError)
  })

  it('allows writes while the browser is online', () => {
    vi.stubGlobal('navigator', { onLine: true })

    expect(() => assertOnline()).not.toThrow()
  })
})
