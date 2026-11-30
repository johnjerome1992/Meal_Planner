import type { BaseRecord } from '../../types/models'

export function withRecordMetadata<T extends BaseRecord>(
  record: T,
  previous?: BaseRecord,
  updatedAt = new Date().toISOString(),
): T {
  return {
    ...record,
    createdAt: previous?.createdAt ?? updatedAt,
    updatedAt,
    deleted: previous?.deleted ?? false,
  }
}

export function asSoftDeleted<T extends BaseRecord>(
  record: T,
  updatedAt = new Date().toISOString(),
): T {
  return { ...record, deleted: true, updatedAt }
}
