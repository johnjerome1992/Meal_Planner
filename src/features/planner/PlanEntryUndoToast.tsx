import { useCallback, useState } from 'react'
import { Toast } from '../../components/Toast'
import { useRepositories } from '../../data/DataProvider'
import type { PlanEntry } from '../../types/models'
import { en } from '../../i18n/en'

export function PlanEntryUndoToast({
  entry,
  onDismiss,
}: {
  entry: PlanEntry
  onDismiss: () => void
}) {
  const { plans } = useRepositories()
  const [restoring, setRestoring] = useState(false)
  const [failed, setFailed] = useState(false)

  const undo = useCallback(async () => {
    if (restoring) {
      return
    }

    setRestoring(true)
    const timestamp = new Date().toISOString()
    try {
      await plans.upsertEntry({
        ...entry,
        id: globalThis.crypto.randomUUID(),
        createdAt: timestamp,
        updatedAt: timestamp,
        deleted: false,
      })
      onDismiss()
    } catch {
      setFailed(true)
      setRestoring(false)
    }
  }, [entry, onDismiss, plans, restoring])

  if (failed) {
    return (
      <Toast
        key={`${entry.id}-error`}
        message={en.toast.undoError}
        role="alert"
        onDismiss={onDismiss}
      />
    )
  }

  return (
    <Toast
      key={entry.id}
      message={en.toast.entryCleared}
      actionLabel={en.toast.undo}
      actionDisabled={restoring}
      onAction={() => void undo()}
      onDismiss={onDismiss}
    />
  )
}
