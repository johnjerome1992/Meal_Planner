import { useCallback, useState } from 'react'
import { Toast } from '../../components/Toast'
import { useRepositories } from '../../data/DataProvider'
import type { Meal } from '../../types/models'
import { en } from '../../i18n/en'

export function MealDeleteUndoToast({
  meal,
  onDismiss,
}: {
  meal: Meal
  onDismiss: () => void
}) {
  const { meals } = useRepositories()
  const [restoring, setRestoring] = useState(false)
  const [failed, setFailed] = useState(false)

  const undo = useCallback(async () => {
    if (restoring) {
      return
    }

    setRestoring(true)
    try {
      await meals.upsert({
        ...meal,
        deleted: false,
        updatedAt: new Date().toISOString(),
      })
      onDismiss()
    } catch {
      setFailed(true)
      setRestoring(false)
    }
  }, [meal, meals, onDismiss, restoring])

  if (failed) {
    return (
      <Toast
        message={en.meals.undoError}
        role="alert"
        onDismiss={onDismiss}
      />
    )
  }

  return (
    <Toast
      message={en.meals.mealDeleted}
      actionLabel={en.toast.undo}
      actionDisabled={restoring}
      onAction={() => void undo()}
      onDismiss={onDismiss}
    />
  )
}
