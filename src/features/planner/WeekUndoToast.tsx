import { useCallback, useState } from 'react'
import { Toast } from '../../components/Toast'
import { useRepositories } from '../../data/DataProvider'
import type { PlanEntry } from '../../types/models'
import { en } from '../../i18n/en'

export function WeekUndoToast({
  entries,
  onDismiss,
}: {
  entries: PlanEntry[]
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
    const updatedAt = new Date().toISOString()
    try {
      for (const entry of entries) {
        await plans.upsertEntry({ ...entry, updatedAt, deleted: false })
      }
      onDismiss()
    } catch {
      setFailed(true)
      setRestoring(false)
    }
  }, [entries, onDismiss, plans, restoring])

  if (failed) {
    return (
      <Toast
        message={en.planner.weekUndoError}
        role="alert"
        onDismiss={onDismiss}
      />
    )
  }

  return (
    <Toast
      message={en.planner.weekCleared}
      actionLabel={en.toast.undo}
      actionDisabled={restoring}
      onAction={() => void undo()}
      onDismiss={onDismiss}
    />
  )
}
