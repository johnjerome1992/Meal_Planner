import { describe, expect, it } from 'vitest'
import { parseDishInput } from './parseDishInput'

describe('parseDishInput', () => {
  it.each([
    ['White rice + Chicken curry', ['White rice', 'Chicken curry']],
    ['A+B+C', ['A', 'B', 'C']],
    ['  Rice  +  ', ['Rice']],
    ['', []],
    ['Mac & cheese', ['Mac & cheese']],
    ['Rice + rice', ['Rice']],
    ['A +   a + B', ['A', 'B']],
    ['A + B + C + D + E + F + G + H + I + J + K', [
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
      'H',
      'I',
      'J',
    ]],
  ])('parses %s', (input, expected) => {
    expect(parseDishInput(input)).toEqual(expected)
  })
})
