import { describe, expect, it } from 'vitest'
import { householdErrorMessage } from './household'

describe('householdErrorMessage', () => {
  it('explains an invalid invite code in friendly terms', () => {
    expect(householdErrorMessage(new Error('invalid_code'))).toBe(
      "That code doesn't match a household.",
    )
  })

  it('asks users to reload when they are not authenticated', () => {
    expect(householdErrorMessage(new Error('not_authenticated'))).toBe(
      'Your sign-in has expired. Please reload the app and try again.',
    )
  })
})
