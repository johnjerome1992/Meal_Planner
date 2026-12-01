import { useCallback, useState } from 'react'
import { Toast } from '../../components/Toast'
import { useRepositories } from '../../data/DataProvider'
import { en } from '../../i18n/en'

export function PlanEntryUndoToast({
  entryIds,
  onDismiss,
}: {
  entryIds: string[]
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
    try {
      await plans.restoreEntries(entryIds)
      onDismiss()
    } catch {
      setFailed(true)
      setRestoring(false)
    }
  }, [entryIds, onDismiss, plans, restoring])

  if (failed) {
    return (
      <Toast
        key={`${entryIds.join('|')}-error`}
        message={en.toast.undoError}
        role="alert"
        onDismiss={onDismiss}
      />
    )
  }

  return (
    <Toast
      key={entryIds.join('|')}
      message={en.toast.entryCleared}
      actionLabel={en.toast.undo}
      actionDisabled={restoring}
      onAction={() => void undo()}
      onDismiss={onDismiss}
    />
  )
}
