import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { en } from '../i18n/en'

export function PwaUpdatePrompt() {
  const [updateError, setUpdateError] = useState(false)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true })

  async function reloadWithUpdate() {
    setUpdateError(false)
    try {
      await updateServiceWorker(true)
    } catch {
      setUpdateError(true)
    }
  }

  if (!needRefresh) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[100] mx-auto flex max-w-lg flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-lg sm:inset-x-auto sm:bottom-4 sm:right-4"
    >
      <div>
        <p>{en.pwa.updateAvailable}</p>
        {updateError && (
          <p role="alert" className="mt-1 text-amber-200">
            {en.pwa.updateError}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => void reloadWithUpdate()}
        className="min-h-11 rounded-lg bg-white px-4 font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {en.pwa.reload}
      </button>
    </div>
  )
}
