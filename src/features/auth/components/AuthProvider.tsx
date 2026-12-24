import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isSupabaseConfigured } from '@/config/env'
import { forgetThisDevice } from '@/features/notifications'
import { clearPersistedCache } from '@/lib/query/persist'
import { clearSignedUrls } from '@/lib/signed-url-cache'
import { AuthContext, type AuthContextValue } from '../hooks/auth-context'
import { authService } from '../services'
import { readRecoveryMarker, writeRecoveryMarker } from '../services/recovery-marker'
import type { AuthService } from '../services/auth-service'
import type { AuthStatus, AuthUser } from '../types'

type AuthState = {
  status: AuthStatus
  user: AuthUser | null
  /** The user whose session a password-reset link created, until they change the password. */
  recoveryUserId: string | null
}

const INITIAL_STATE: AuthState = { status: 'loading', user: null, recoveryUserId: null }

function sameUser(a: AuthUser | null, b: AuthUser | null): boolean {
  if (a === null || b === null) return a === b
  return a.id === b.id && a.email === b.email && a.displayName === b.displayName
}

type AuthProviderProps = {
  children: ReactNode
  /** Defaults to the real service; tests pass a fake. */
  service?: AuthService
  /** Defaults to whether Supabase is configured. */
  isConfigured?: boolean
}

/**
 * Holds who is signed in. Driven only by `service.onChange` (there is no separate "get session"
 * call), so the first event moves `loading` to a real state. Cached server data belongs to one
 * person, so the query cache is cleared on sign-out and whenever the user id changes.
 */
export function AuthProvider({
  children,
  service = authService,
  isConfigured = isSupabaseConfigured,
}: AuthProviderProps) {
  const queryClient = useQueryClient()
  // Mirrors `state.recoveryUserId` so the subscription and `updatePassword` can change it in step
  // with the tab's stored marker without reading stale state.
  const [storedRecovery] = useState(readRecoveryMarker)
  const recovery = useRef<string | null>(storedRecovery)
  const [state, setState] = useState<AuthState>({
    ...INITIAL_STATE,
    recoveryUserId: storedRecovery,
  })

  useEffect(() => {
    // Each (re)subscription starts clean, which keeps StrictMode's double mount harmless.
    let active = true
    let currentUserId: string | null = null

    const unsubscribe = service.onChange((event, user) => {
      if (!active) return

      const userChanged = currentUserId !== null && user !== null && user.id !== currentUserId
      // No one signed in (including a session that expired while the app was closed) means nothing
      // cached may be kept, because the stored copy belongs to whoever was last signed in.
      if (event === 'SIGNED_OUT' || userChanged || user === null) {
        // Cached data belongs to one person: forget it in memory, on the device and the photo links.
        queryClient.clear()
        clearPersistedCache()
        clearSignedUrls()
      }
      currentUserId = user?.id ?? null

      const status: AuthStatus = user ? 'authenticated' : 'unauthenticated'
      // A recovery marker belongs to the session the link created: a session for anyone else, or
      // none, voids it.
      let recoveryUserId = recovery.current
      if (event === 'PASSWORD_RECOVERY') recoveryUserId = user?.id ?? null
      else if (user === null || user.id !== recoveryUserId) recoveryUserId = null
      if (recoveryUserId !== recovery.current) {
        recovery.current = recoveryUserId
        writeRecoveryMarker(recoveryUserId)
      }

      // The provider is re-notified of the same user (for example on tab focus): keep the
      // existing state object so nothing re-renders.
      setState((previous) =>
        previous.status === status &&
        sameUser(previous.user, user) &&
        previous.recoveryUserId === recoveryUserId
          ? previous
          : { status, user, recoveryUserId },
      )
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [service, queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      user: state.user,
      isConfigured,
      passwordRecovery: state.user !== null && state.user.id === state.recoveryUserId,
      signIn: (input) => service.signIn(input),
      signUp: (input) => service.signUp(input),
      signOut: async () => {
        await forgetThisDevice()
        return service.signOut()
      },
      requestPasswordReset: (input) => service.requestPasswordReset(input),
      updatePassword: async (input) => {
        await service.updatePassword(input)
        // The link has done its job: the reset page is not a way to change the password again.
        recovery.current = null
        writeRecoveryMarker(null)
        setState((previous) => ({ ...previous, recoveryUserId: null }))
      },
    }),
    [state, isConfigured, service],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
