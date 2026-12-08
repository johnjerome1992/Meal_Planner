import type { Session } from '@supabase/supabase-js'
import { getSupabaseClient } from './client'

let pendingSession: Promise<Session> | undefined

export function ensureSession(
  getCaptchaToken: () => Promise<string>,
): Promise<Session> {
  if (!pendingSession) {
    pendingSession = (async () => {
      const supabase = getSupabaseClient()
      const { data, error } = await supabase.auth.getSession()

      if (error) {
        throw error
      }

      if (data.session) {
        return data.session
      }

      const captchaToken = await getCaptchaToken()
      const { data: signInData, error: signInError } =
        await supabase.auth.signInAnonymously({
          options: { captchaToken },
        })

      if (signInError) {
        throw signInError
      }

      if (!signInData.session) {
        throw new Error(
          'Anonymous sign-in succeeded but did not return a session.',
        )
      }

      return signInData.session
    })()
  }

  const sessionPromise = pendingSession
  return sessionPromise.finally(() => {
    if (pendingSession === sessionPromise) {
      pendingSession = undefined
    }
  })
}
