import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  householdErrorMessage,
  joinHousehold,
} from '../../data/supabase/household'
import { useHousehold } from './AuthGate'
import { WelcomeScreen } from './WelcomeScreen'

export function JoinRoute() {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const { activateHousehold } = useHousehold()
  const attemptedCode = useRef<string>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (attemptedCode.current === code) {
      return
    }
    attemptedCode.current = code

    void joinHousehold(code)
      .then(activateHousehold)
      .then(() => {
        navigate('/', { replace: true })
      })
      .catch((cause: unknown) => {
        setError(householdErrorMessage(cause))
      })
  }, [activateHousehold, code, navigate])

  if (error) {
    return <WelcomeScreen initialCode={code} initialError={error} />
  }

  return (
    <main
      role="status"
      aria-live="polite"
      className="grid min-h-[100dvh] place-items-center px-4 py-10"
    >
      <p className="text-sm font-medium text-slate-700">
        Joining your household...
      </p>
    </main>
  )
}
