import { useCallback, useState } from 'react'
import { Toast } from '../../components/Toast'
import { useRepositories } from '../../data/DataProvider'
import type { PantryItem } from '../../types/models'
import { en } from '../../i18n/en'

export function PantryUndoToast({
  item,
  onDismiss,
}: {
  item: PantryItem
  onDismiss: () => void
}) {
  const { pantry } = useRepositories()
  const [restoring, setRestoring] = useState(false)
  const [failed, setFailed] = useState(false)

  const undo = useCallback(async () => {
    if (restoring) {
      return
    }

    setRestoring(true)
    try {
      await pantry.upsert({
        ...item,
        deleted: false,
        updatedAt: new Date().toISOString(),
      })
      onDismiss()
    } catch {
      setFailed(true)
      setRestoring(false)
    }
  }, [item, onDismiss, pantry, restoring])

  if (failed) {
    return (
      <Toast
        message={en.pantry.undoError}
        role="alert"
        onDismiss={onDismiss}
      />
    )
  }

  return (
    <Toast
      message={en.pantry.removed}
      actionLabel={en.toast.undo}
      actionDisabled={restoring}
      onAction={() => void undo()}
      onDismiss={onDismiss}
    />
  )
}
