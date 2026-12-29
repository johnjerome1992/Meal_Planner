import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { NavLink } from 'react-router-dom'
import { useConnectionStatus } from '../data/supabase/RealtimeProvider'
import { en } from '../i18n/en'
import { PageTitle } from './PageTitle'

export function SettingsLink() {
  return (
    <NavLink
      to="/settings"
      aria-label={en.navigation.settings}
      title={en.navigation.settings}
      className={({ isActive }) =>
        [
          'inline-flex size-11 shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
          isActive
            ? 'bg-[#eaf1e9] text-[#355d3d]'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950',
        ].join(' ')
      }
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="size-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 8.25a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Z"
        />
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="m19.4 15 .1.1a1.8 1.8 0 1 1-2.55 2.55l-.1-.1a1.8 1.8 0 0 0-3.06 1.27v.28a1.8 1.8 0 1 1-3.6 0v-.15a1.8 1.8 0 0 0-3.07-1.27l-.1.1a1.8 1.8 0 1 1-2.55-2.55l.1-.1a1.8 1.8 0 0 0-1.27-3.06h-.28a1.8 1.8 0 1 1 0-3.6h.15a1.8 1.8 0 0 0 1.27-3.07l-.1-.1a1.8 1.8 0 1 1 2.55-2.55l.1.1a1.8 1.8 0 0 0 3.06-1.27v-.28a1.8 1.8 0 1 1 3.6 0v.15a1.8 1.8 0 0 0 3.07 1.27l.1-.1a1.8 1.8 0 1 1 2.55 2.55l-.1.1a1.8 1.8 0 0 0 1.27 3.06h.28a1.8 1.8 0 1 1 0 3.6h-.15A1.8 1.8 0 0 0 19.4 15Z"
        />
      </svg>
    </NavLink>
  )
}

export function PageHeader({
  title,
  id,
  actions,
}: {
  title: string
  id?: string
  actions?: ReactNode
}) {
  const connectionStatus = useConnectionStatus()
  const [mobileHeader, setMobileHeader] = useState<HTMLElement | null>(null)
  const connectionLabel =
    connectionStatus === 'live'
      ? en.connection.live
      : connectionStatus === 'reconnecting'
        ? en.connection.reconnecting
        : en.connection.offline

  useLayoutEffect(() => {
    setMobileHeader(document.getElementById('mobile-page-header'))
  }, [])

  return (
    <>
      <div className="hidden items-center justify-between gap-3 min-[900px]:flex">
        <PageTitle id={id} title={title} />
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
      {mobileHeader &&
        createPortal(
          <div className="mx-auto flex h-[var(--phone-top-bar-height)] max-w-7xl items-center gap-1 pl-[calc(var(--phone-screen-padding)+env(safe-area-inset-left))] pr-[calc(var(--phone-screen-padding)+env(safe-area-inset-right))]">
            <h1 className="min-w-0 flex-1 truncate text-[length:var(--phone-page-title-size)] font-medium tracking-tight text-slate-900">
              {title}
            </h1>
            {actions && (
              <div className="flex shrink-0 items-center gap-1">{actions}</div>
            )}
            <span
              role="status"
              aria-label={connectionLabel}
              title={connectionLabel}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-600"
            >
              <span
                aria-hidden="true"
                className={[
                  'size-2.5 rounded-full',
                  connectionStatus === 'live'
                    ? 'bg-green-600'
                    : connectionStatus === 'reconnecting'
                      ? 'bg-amber-500'
                      : 'bg-slate-400',
                ].join(' ')}
              />
            </span>
            <SettingsLink />
          </div>,
          mobileHeader,
        )}
    </>
  )
}
