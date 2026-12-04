import { describe, expect, it } from 'vitest'
import {
  formatJoinCode,
  isValidJoinCode,
  normalizeJoinCode,
} from './joinCode'

describe('join code helpers', () => {
  it('normalizes lowercase codes with spaces and dashes', () => {
    expect(normalizeJoinCode('abcd - efgh 2345')).toBe('ABCDEFGH2345')
  })

  it('formats a normalized code in groups of four', () => {
    expect(formatJoinCode('abcdefgh2345')).toBe('ABCD-EFGH-2345')
  })

  it('validates the 12-character household alphabet', () => {
    expect(isValidJoinCode('ABCD-EFGH-2345')).toBe(true)
    expect(isValidJoinCode('ABCD-EFGH-01I5')).toBe(false)
    expect(isValidJoinCode('ABCD-EFGH-234')).toBe(false)
  })
})
