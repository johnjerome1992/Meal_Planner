import { describe, expect, it } from 'vitest'
import { isLocalWriteEcho, isRemoteCellChange } from './cellChanges'

const cell = { date: '2026-12-04', plan: 'adults' as const, slot: 'dinner' as const }

describe('isRemoteCellChange', () => {
  it('matches a remote change for the open cell', () => {
    expect(
      isRemoteCellChange(
        {
          source: 'remote',
          newRecord: {
            entry_date: cell.date,
            plan: cell.plan,
            slot: cell.slot,
          },
        },
        cell,
      ),
    ).toBe(true)
  })

  it('matches remote deletions using the old record', () => {
    expect(
      isRemoteCellChange(
        {
          source: 'remote',
          oldRecord: {
            entry_date: cell.date,
            plan: cell.plan,
            slot: cell.slot,
          },
        },
        cell,
      ),
    ).toBe(true)
  })

  it('ignores local changes and remote changes to other cells', () => {
    expect(
      isRemoteCellChange(
        {
          source: 'local',
          newRecord: {
            entry_date: cell.date,
            plan: cell.plan,
            slot: cell.slot,
          },
        },
        cell,
      ),
    ).toBe(false)
    expect(
      isRemoteCellChange(
        {
          source: 'remote',
          newRecord: {
            entry_date: cell.date,
            plan: cell.plan,
            slot: 'lunch',
          },
        },
        cell,
      ),
    ).toBe(false)
  })
})

describe('isLocalWriteEcho', () => {
  it('identifies remote events for entries included in a local write', () => {
    expect(
      isLocalWriteEcho(
        { source: 'remote', newRecord: { id: 'entry-1' } },
        new Set(['entry-1']),
      ),
    ).toBe(true)
    expect(
      isLocalWriteEcho(
        { source: 'remote', newRecord: { id: 'entry-2' } },
        new Set(['entry-1']),
      ),
    ).toBe(false)
  })
})
