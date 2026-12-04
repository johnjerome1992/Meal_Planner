import { afterEach, describe, expect, it, vi } from 'vitest'
import { changeBus } from './changeBus'

describe('changeBus', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('notifies subscribers and stops after unsubscribe', () => {
    const listener = vi.fn()
    const unsubscribe = changeBus.on('meals', listener)

    changeBus.emit('meals')
    unsubscribe()
    changeBus.emit('meals')

    expect(listener).toHaveBeenCalledTimes(1)
  })
})
