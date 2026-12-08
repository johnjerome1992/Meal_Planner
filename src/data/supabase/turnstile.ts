interface TurnstileRenderOptions {
  sitekey: string
  size: 'invisible'
  callback: (token: string) => void
  'error-callback': () => void
  'expired-callback': () => void
}

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: TurnstileRenderOptions,
  ) => string
  execute: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const scriptId = 'cloudflare-turnstile-api'
let scriptPromise: Promise<TurnstileApi> | undefined

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) {
    return Promise.resolve(window.turnstile)
  }

  if (!scriptPromise) {
    const loading = new Promise<TurnstileApi>((resolve, reject) => {
      const script = document.createElement('script')
      script.id = scriptId
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.defer = true
      script.onload = () => {
        if (window.turnstile) {
          resolve(window.turnstile)
        } else {
          script.remove()
          reject(new Error('The Turnstile script did not initialize.'))
        }
      }
      script.onerror = () => {
        script.remove()
        reject(new Error('The Turnstile script could not be loaded.'))
      }
      document.head.append(script)
    })
    scriptPromise = loading.catch((error: unknown) => {
      scriptPromise = undefined
      throw error
    })
  }

  const pendingScript = scriptPromise
  if (!pendingScript) {
    throw new Error('The Turnstile script could not be loaded.')
  }
  return pendingScript
}

export async function getTurnstileToken(): Promise<string> {
  const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY
  if (!sitekey) {
    throw new Error(
      'Turnstile is not configured. Set VITE_TURNSTILE_SITE_KEY.',
    )
  }

  const turnstile = await loadTurnstile()
  const container = document.createElement('div')
  container.setAttribute('aria-hidden', 'true')
  document.body.append(container)

  return new Promise((resolve, reject) => {
    let widgetId: string | undefined
    let completed = false
    const timeout = window.setTimeout(() => {
      finish(new Error('The Turnstile check timed out.'))
    }, 90_000)

    function finish(error?: Error, token?: string) {
      if (completed) {
        return
      }
      completed = true
      window.clearTimeout(timeout)
      if (widgetId) {
        turnstile.remove(widgetId)
      }
      container.remove()
      if (error) {
        reject(error)
      } else if (token) {
        resolve(token)
      } else {
        reject(new Error('The Turnstile check did not return a token.'))
      }
    }

    try {
      widgetId = turnstile.render(container, {
        sitekey,
        size: 'invisible',
        callback: (token) => finish(undefined, token),
        'error-callback': () =>
          finish(new Error('The Turnstile check could not be completed.')),
        'expired-callback': () =>
          finish(new Error('The Turnstile check expired.')),
      })
      turnstile.execute(widgetId)
    } catch (error) {
      finish(
        error instanceof Error
          ? error
          : new Error('The Turnstile check could not be started.'),
      )
    }
  })
}
