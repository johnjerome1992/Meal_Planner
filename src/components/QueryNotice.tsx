import { en } from '../i18n/en'

export function QueryNotice({
  error,
  onRetry,
}: {
  error: unknown
  onRetry: () => Promise<void>
}) {
  if (!error) {
    return null
  }

  return (
    <div
      role="alert"
      className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      <span>{en.data.refreshError}</span>
      <button
        type="button"
        onClick={() => void onRetry()}
        className="min-h-11 rounded-lg px-3 font-semibold text-red-800 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        {en.data.retry}
      </button>
    </div>
  )
}
