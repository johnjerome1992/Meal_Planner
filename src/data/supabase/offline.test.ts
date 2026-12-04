import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  assertOnline,
  OfflineError,
  setNetworkUnavailable,
} from './offline'

describe('assertOnline', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    setNetworkUnavailable(false)
  })

  it('throws OfflineError when the browser is offline', () => {
    vi.stubGlobal('navigator', { onLine: false })

    expect(() => assertOnline()).toThrow(OfflineError)
  })

  it('allows writes while the browser is online', () => {
    vi.stubGlobal('navigator', { onLine: true })

    expect(() => assertOnline()).not.toThrow()
  })

  it('shows the offline error after a network failure marks connectivity unavailable', () => {
    vi.stubGlobal('navigator', { onLine: true })
    setNetworkUnavailable(true)

    expect(() => assertOnline()).toThrow(OfflineError)
  })
})
