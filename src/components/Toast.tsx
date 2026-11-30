import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { en } from '../i18n/en'

export function Toast({
  message,
  onDismiss,
  actionLabel,
  onAction,
  actionDisabled = false,
  role = 'status',
}: {
  message: string
  onDismiss: () => void
  actionLabel?: string
  onAction?: () => void
  actionDisabled?: boolean
  role?: 'status' | 'alert'
}) {
  useEffect(() => {
    const timeout = window.setTimeout(onDismiss, 6000)
    return () => window.clearTimeout(timeout)
  }, [onDismiss])

  return createPortal(
    <div
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      className="fixed bottom-20 right-3 z-[70] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 shadow-lg md:bottom-6 md:right-6 md:max-w-[calc(100vw-2rem)] md:gap-4 md:px-4"
    >
      <span>{message}</span>
      {actionLabel && onAction && (
        <button
          type="button"
          disabled={actionDisabled}
          onClick={onAction}
          className="min-h-11 rounded-lg px-3 font-semibold text-[#355d3d] hover:bg-[#eef4ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c] disabled:cursor-wait disabled:opacity-60"
        >
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        aria-label={en.toast.dismiss}
        onClick={onDismiss}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
      >
        <span aria-hidden="true">×</span>
      </button>
    </div>,
    document.body,
  )
}
