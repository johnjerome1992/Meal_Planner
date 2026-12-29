import { useEffect, useState } from 'react'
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
  const [keyboardBottom, setKeyboardBottom] = useState<number>()

  useEffect(() => {
    if (!window.matchMedia('(max-width: 899px)').matches) {
      setKeyboardBottom(undefined)
      return
    }

    const updateKeyboardPosition = () => {
      const viewport = window.visualViewport
      if (!viewport) {
        setKeyboardBottom(undefined)
        return
      }
      const keyboardInset =
        window.innerHeight - (viewport.offsetTop + viewport.height)
      setKeyboardBottom(keyboardInset > 100 ? keyboardInset + 8 : undefined)
    }

    updateKeyboardPosition()
    window.visualViewport?.addEventListener('resize', updateKeyboardPosition)
    window.visualViewport?.addEventListener('scroll', updateKeyboardPosition)
    window.addEventListener('resize', updateKeyboardPosition)
    return () => {
      window.visualViewport?.removeEventListener(
        'resize',
        updateKeyboardPosition,
      )
      window.visualViewport?.removeEventListener(
        'scroll',
        updateKeyboardPosition,
      )
      window.removeEventListener('resize', updateKeyboardPosition)
    }
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(onDismiss, 6000)
    return () => window.clearTimeout(timeout)
  }, [onDismiss])

  return createPortal(
    <div
      role={role}
      aria-live={role === 'alert' ? 'assertive' : 'polite'}
      style={keyboardBottom === undefined ? undefined : { bottom: `${keyboardBottom}px` }}
      className="fixed bottom-[calc(var(--phone-bottom-nav-height)+env(safe-area-inset-bottom)+0.5rem)] right-3 z-[70] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 shadow-lg md:right-6 md:max-w-[calc(100vw-2rem)] md:gap-4 md:px-4 min-[900px]:bottom-6"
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
