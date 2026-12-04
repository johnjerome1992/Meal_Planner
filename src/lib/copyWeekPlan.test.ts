import { describe, expect, it } from 'vitest'
import type { PlanEntry } from '../types/models'
import { planCopyWeek } from './copyWeekPlan'

function entry(
  id: string,
  date: string,
  slot: PlanEntry['slot'] = 'dinner',
): PlanEntry {
  return {
    id,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deleted: false,
    weekStart: '2026-01-05',
    date,
    plan: 'adults',
    slot,
    title: `Dish ${id}`,
    order: 0,
  }
}

describe('planCopyWeek', () => {
  it('replaces target entries and copies every source entry', () => {
    const result = planCopyWeek(
      [entry('source', '2026-01-06')],
      [entry('target', '2026-01-13')],
      '2026-01-05',
      '2026-01-12',
      'replace',
    )

    expect(result.toDeleteIds).toEqual(['target'])
    expect(result.toInsert).toEqual([
      {
        weekStart: '2026-01-12',
        date: '2026-01-13',
        plan: 'adults',
        slot: 'dinner',
        mealId: undefined,
        title: 'Dish source',
        details: undefined,
        order: 0,
      },
    ])
  })

  it('fills only unoccupied cells', () => {
    const result = planCopyWeek(
      [entry('occupied', '2026-01-06'), entry('empty', '2026-01-07')],
      [entry('existing', '2026-01-13')],
      '2026-01-05',
      '2026-01-12',
      'fill_empty',
    )

    expect(result.toDeleteIds).toEqual([])
    expect(result.toInsert.map(({ title, date }) => ({ title, date }))).toEqual([
      { title: 'Dish empty', date: '2026-01-14' },
    ])
  })

  it('shifts dates by seven calendar days across month and year boundaries', () => {
    const monthBoundary = planCopyWeek(
      [entry('month', '2026-01-29')],
      [],
      '2026-01-26',
      '2026-02-02',
      'replace',
    )
    const yearBoundary = planCopyWeek(
      [entry('year', '2026-12-29')],
      [],
      '2026-12-28',
      '2027-01-04',
      'replace',
    )

    expect(monthBoundary.toInsert[0]?.date).toBe('2026-02-05')
    expect(yearBoundary.toInsert[0]?.date).toBe('2027-01-05')
  })

  it('does nothing when source and target weeks are the same', () => {
    expect(
      planCopyWeek(
        [entry('same', '2026-01-06')],
        [entry('same-target', '2026-01-06')],
        '2026-01-05',
        '2026-01-05',
        'replace',
      ),
    ).toEqual({ toInsert: [], toDeleteIds: [] })
  })
})
