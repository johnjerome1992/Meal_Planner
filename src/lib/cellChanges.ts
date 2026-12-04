import type { TableChangeEvent } from '../data/supabase/changeBus'
import type { MealSlot, PlanType } from '../types/models'

interface CellAddress {
  date: string
  plan: PlanType
  slot: MealSlot
}

function isCellRecord(
  record: unknown,
  cell: CellAddress,
): boolean {
  if (typeof record !== 'object' || record === null) {
    return false
  }

  const row = record as Record<string, unknown>
  return (
    row.entry_date === cell.date &&
    row.plan === cell.plan &&
    row.slot === cell.slot
  )
}

export function isRemoteCellChange(
  event: TableChangeEvent,
  cell: CellAddress,
): boolean {
  return (
    event.source === 'remote' &&
    (isCellRecord(event.newRecord, cell) ||
      isCellRecord(event.oldRecord, cell))
  )
}

function getRecordId(record: unknown): string | undefined {
  if (typeof record !== 'object' || record === null || !('id' in record)) {
    return undefined
  }

  const id = (record as { id?: unknown }).id
  return typeof id === 'string' ? id : undefined
}

export function isLocalWriteEcho(
  event: TableChangeEvent,
  localWriteIds: ReadonlySet<string>,
): boolean {
  return (
    event.source === 'remote' &&
    [event.newRecord, event.oldRecord].some((record) => {
      const id = getRecordId(record)
      return id !== undefined && localWriteIds.has(id)
    })
  )
}
