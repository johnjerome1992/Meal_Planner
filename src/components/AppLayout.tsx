import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Toast } from './Toast'
import {
  isNetworkUnavailable,
  onNetworkStatusChange,
  onOfflineError,
} from '../data/supabase/offline'
import { useConnectionStatus } from '../data/supabase/RealtimeProvider'
import { usePantryItems } from '../data/hooks'
import { en } from '../i18n/en'

const primaryNavigation = [
  { to: '/', label: en.navigation.planner },
  { to: '/meals', label: en.navigation.meals },
  { to: '/pantry', label: en.navigation.pantry },
  { to: '/to-buy', label: en.navigation.toBuy, showCount: true },
] as const

function PrimaryNavigationLink({
  to,
  label,
  showCount = false,
  toBuyCount = 0,
  mobile = false,
}: {
  to: string
  label: string
  showCount?: boolean
  toBuyCount?: number
  mobile?: boolean
}) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      aria-label={
        showCount ? en.toBuy.navigationCount(toBuyCount) : undefined
      }
      className={({ isActive }) =>
        [
          'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
          mobile
            ? 'h-14 flex-1 flex-col gap-0 px-1 text-[0.7rem] leading-4'
            : 'px-3 text-sm',
          isActive
            ? 'bg-[#eaf1e9] text-[#355d3d]'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950',
        ].join(' ')
      }
    >
      {mobile && <MobileNavigationIcon to={to} />}
      <span>{label}</span>
      {showCount && (
        <span
          aria-hidden="true"
          className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#eaf1e9] px-1.5 py-0.5 text-[0.7rem] font-semibold leading-none text-[#355d3d]"
        >
          {toBuyCount}
        </span>
      )}
    </NavLink>
  )
}

function MobileNavigationIcon({ to }: { to: string }) {
  const iconPath =
    to === '/'
      ? 'M3 10.5 12 3l9 7.5M5.25 9v11.25h13.5V9M9 20.25v-6h6v6'
      : to === '/meals'
        ? 'M5.25 4.5h13.5v15H5.25zM8.25 8.25h7.5M8.25 12h7.5M8.25 15.75h4.5'
        : to === '/pantry'
          ? 'm4.5 7.5 7.5-4.125L19.5 7.5v9L12 20.625 4.5 16.5zM4.5 7.5 12 12l7.5-4.5M12 12v8.625'
          : 'M3 4.5h2.25l2.25 11.25h10.5l2.25-8.25H6.75M9 19.5h.008M18 19.5h.008'

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5 shrink-0"
    >
      <path d={iconPath} />
    </svg>
  )
}

function SettingsLink() {
  return (
    <NavLink
      to="/settings"
      aria-label={en.navigation.settings}
      title={en.navigation.settings}
      className={({ isActive }) =>
        [
          'inline-flex size-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]',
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

export function AppLayout() {
  const pantryItems = usePantryItems()
  const connectionStatus = useConnectionStatus()
  const [networkUnavailable, setNetworkUnavailable] =
    useState(isNetworkUnavailable)
  const [offlineErrorVisible, setOfflineErrorVisible] = useState(false)
  const dismissOfflineError = useCallback(
    () => setOfflineErrorVisible(false),
    [],
  )
  const toBuyCount =
    pantryItems.data?.filter((item) => item.needsToBuy).length ?? 0
  const showOfflineBanner =
    connectionStatus === 'offline' ||
    networkUnavailable ||
    (!pantryItems.loading && pantryItems.stale && !pantryItems.error)
  const connectionLabel =
    connectionStatus === 'live'
      ? en.connection.live
      : connectionStatus === 'reconnecting'
        ? en.connection.reconnecting
        : en.connection.offline

  useEffect(() => {
    const unsubscribeOfflineErrors = onOfflineError(() =>
      setOfflineErrorVisible(true),
    )
    const unsubscribeNetworkStatus = onNetworkStatusChange(
      setNetworkUnavailable,
    )
    return () => {
      unsubscribeOfflineErrors()
      unsubscribeNetworkStatus()
    }
  }, [])

  return (
    <div className="app-shell flex min-h-[100dvh] min-w-0 flex-col">
      <a
        href="#main-content"
        className="app-skip-link sr-only z-20 rounded-md bg-white px-4 py-3 text-[#355d3d] focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:outline-2 focus:outline-offset-2 focus:outline-[#426d4c]"
      >
        {en.accessibility.skipToContent}
      </a>

      <header className="app-header sticky top-0 z-10 border-b border-slate-200 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] sm:pl-[calc(1.5rem+env(safe-area-inset-left))] sm:pr-[calc(1.5rem+env(safe-area-inset-right))] lg:pl-[calc(2rem+env(safe-area-inset-left))] lg:pr-[calc(2rem+env(safe-area-inset-right))]">
          <Link
            to="/"
            aria-label={en.appName}
            className="inline-flex min-h-11 items-center gap-3 rounded-lg text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#426d4c]"
          >
            <span
              aria-hidden="true"
              className="grid size-9 place-items-center rounded-xl bg-[#eaf1e9] text-[#426d4c]"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="size-5">
                <path d="M19.6 4.4c-6.1.1-10.1 1.8-12.2 5.1-1.4 2.2-1.3 4.5-.7 6.1l-2.1 2.1a1 1 0 0 0 1.4 1.4l2.1-2.1c1.7.6 4 .7 6.1-.7 3.3-2.1 5-6.1 5.1-12.2a.7.7 0 0 0-.7-.7Zm-5.8 8.9a7.1 7.1 0 0 1-3.8 1.4l6.1-6.1a7.1 7.1 0 0 1-2.3 4.7Z" />
              </svg>
            </span>
            <span className="hidden text-base font-semibold tracking-tight sm:inline sm:text-lg">
              {en.appName}
            </span>
          </Link>

          <nav
            aria-label={en.accessibility.primaryNavigation}
            className="hidden items-center gap-1 min-[900px]:flex"
          >
            {primaryNavigation.map((item) => (
              <PrimaryNavigationLink
                key={item.to}
                {...item}
                toBuyCount={
                  'showCount' in item && item.showCount
                    ? toBuyCount
                    : undefined
                }
              />
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <span
              role="status"
              className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-slate-600 sm:px-3 sm:text-sm"
              aria-label={connectionLabel}
              title={connectionLabel}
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
              {connectionLabel}
            </span>
            <SettingsLink />
          </div>
        </div>
      </header>

      {showOfflineBanner && (
        <p
          role="status"
          className="border-b border-slate-200 bg-slate-100 px-4 py-2 text-center text-sm text-slate-700"
        >
          {en.connection.offlineBanner}
        </p>
      )}

      <main
        id="main-content"
        className="mx-auto min-w-0 w-full max-w-7xl flex-1 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] pt-8 pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pl-[calc(1.5rem+env(safe-area-inset-left))] sm:pr-[calc(1.5rem+env(safe-area-inset-right))] min-[900px]:pb-10 lg:pl-[calc(2rem+env(safe-area-inset-left))] lg:pr-[calc(2rem+env(safe-area-inset-right))]"
      >
        <Outlet />
      </main>

      <nav
        aria-label={en.accessibility.mobileNavigation}
        className="app-mobile-navigation fixed inset-x-0 bottom-0 z-10 h-[calc(3.5rem+env(safe-area-inset-bottom))] border-t border-slate-200 bg-white/95 pl-[calc(0.5rem+env(safe-area-inset-left))] pr-[calc(0.5rem+env(safe-area-inset-right))] pb-[env(safe-area-inset-bottom)] backdrop-blur min-[900px]:hidden"
      >
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between gap-1">
          {primaryNavigation.map((item) => (
            <PrimaryNavigationLink
              key={item.to}
              {...item}
              toBuyCount={
                'showCount' in item && item.showCount
                  ? toBuyCount
                  : undefined
              }
              mobile
            />
          ))}
        </div>
      </nav>
      {offlineErrorVisible && (
        <Toast
          message={en.connection.offlineWriteError}
          onDismiss={dismissOfflineError}
          role="alert"
        />
      )}
    </div>
  )
}
