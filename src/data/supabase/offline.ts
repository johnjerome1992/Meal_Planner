export class OfflineError extends Error {
  constructor() {
    super("You're offline. Changes can't be saved right now.")
    this.name = 'OfflineError'
  }
}

type OfflineErrorListener = () => void
const offlineErrorListeners = new Set<OfflineErrorListener>()
type NetworkStatusListener = (unavailable: boolean) => void
const networkStatusListeners = new Set<NetworkStatusListener>()
let networkUnavailable =
  typeof navigator !== 'undefined' && navigator.onLine === false

export function onOfflineError(listener: OfflineErrorListener): () => void {
  offlineErrorListeners.add(listener)
  return () => offlineErrorListeners.delete(listener)
}

export function isNetworkUnavailable(): boolean {
  return (
    networkUnavailable ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  )
}

export function setNetworkUnavailable(unavailable: boolean): void {
  const nextStatus =
    unavailable ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  if (networkUnavailable === nextStatus) {
    return
  }
  networkUnavailable = nextStatus
  networkStatusListeners.forEach((listener) => listener(nextStatus))
}

export function onNetworkStatusChange(
  listener: NetworkStatusListener,
): () => void {
  networkStatusListeners.add(listener)
  return () => networkStatusListeners.delete(listener)
}

export function isNetworkFailure(error: unknown, depth = 0): boolean {
  if (depth > 3 || typeof error !== 'object' || error === null) {
    return false
  }

  const candidate = error as {
    name?: unknown
    message?: unknown
    cause?: unknown
  }
  if (
    candidate.name === 'FetchError' ||
    candidate.name === 'FunctionsFetchError'
  ) {
    return true
  }

  if (
    typeof candidate.message === 'string' &&
    /failed to fetch|fetch failed|network request failed|networkerror|network unavailable|internet unavailable|no internet|load failed|connection (?:unavailable|lost|refused|reset|timed out)|offline/i.test(
      candidate.message,
    )
  ) {
    return true
  }

  return candidate.cause !== undefined
    ? isNetworkFailure(candidate.cause, depth + 1)
    : false
}

export function assertOnline(): void {
  if (isNetworkUnavailable()) {
    offlineErrorListeners.forEach((listener) => listener())
    throw new OfflineError()
  }
}
