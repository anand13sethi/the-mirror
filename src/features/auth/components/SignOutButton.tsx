import { useRef, useState } from 'react'
import { SubmitButton } from '@/components/common/SubmitButton'
import { toAppError } from '@/lib/errors'
import { useAuth } from '../hooks/use-auth'

/**
 * Signs out. The session change then arrives through the provider, which clears cached data and
 * lets the route guards send the person to /login.
 */
export function SignOutButton() {
  const { signOut } = useAuth()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inFlight = useRef(false)

  async function handleClick() {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setError(null)
    try {
      await signOut()
    } catch (caught) {
      setError(toAppError(caught).message)
      setPending(false)
    } finally {
      inFlight.current = false
    }
  }

  return (
    <div className="grid justify-items-start gap-2">
      <SubmitButton
        variant="secondary"
        className="px-6"
        pending={pending}
        pendingLabel="Signing out…"
        type="button"
        onClick={() => void handleClick()}
      >
        Sign out
      </SubmitButton>
      {error && (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
