export class OfflineError extends Error {
  constructor() {
    super("You're offline. Changes can't be saved right now.")
    this.name = 'OfflineError'
  }
}

type OfflineErrorListener = () => void
const offlineErrorListeners = new Set<OfflineErrorListener>()

export function onOfflineError(listener: OfflineErrorListener): () => void {
  offlineErrorListeners.add(listener)
  return () => offlineErrorListeners.delete(listener)
}

export function assertOnline(): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    offlineErrorListeners.forEach((listener) => listener())
    throw new OfflineError()
  }
}
