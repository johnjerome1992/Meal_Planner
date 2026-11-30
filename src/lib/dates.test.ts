import { describe, expect, it } from 'vitest'
import {
  addWeeks,
  formatWeekRange,
  getWeekDays,
  getWeekStart,
  subtractWeeks,
} from './dates'

describe('week date helpers', () => {
  it('finds the start of a week for Monday and Sunday settings', () => {
    expect(getWeekStart('2026-12-06', 1)).toBe('2026-11-30')
    expect(getWeekStart('2026-12-06', 0)).toBe('2026-12-06')
    expect(getWeekStart('2026-12-07', 1)).toBe('2026-12-07')
  })

  it('uses the local calendar date when given a Date with a time', () => {
    expect(getWeekStart(new Date(2026, 11, 6, 23, 45), 1)).toBe('2026-11-30')
  })

  it('returns all seven local dates across month and year boundaries', () => {
    expect(getWeekDays('2026-12-28')).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ])
    expect(getWeekDays('2026-01-29')).toEqual([
      '2026-01-29',
      '2026-01-30',
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
      '2026-02-03',
      '2026-02-04',
    ])
  })

  it('formats week ranges with years when crossing a year boundary', () => {
    expect(formatWeekRange('2026-12-28', 'en-GB')).toBe(
      'Mon, 28 Dec 2026 – Sun, 3 Jan 2027',
    )
    expect(formatWeekRange('2026-12-07', 'en-GB')).toBe(
      'Mon 7 Dec – Sun, 13 Dec 2026',
    )
  })

  it('adds and subtracts weeks across month and year boundaries', () => {
    expect(addWeeks('2026-12-28')).toBe('2027-01-04')
    expect(subtractWeeks('2027-01-04')).toBe('2026-12-28')
    expect(addWeeks('2026-01-26', 2)).toBe('2026-02-09')
  })
})
