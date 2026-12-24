import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { isSupabaseConfigured } from '@/config/env'
import { forgetThisDevice } from '@/features/notifications'
import { clearPersistedCache } from '@/lib/query/persist'
import { clearSignedUrls } from '@/lib/signed-url-cache'
import { AuthContext, type AuthContextValue } from '../hooks/auth-context'
import { authService } from '../services'
import type { AuthService } from '../services/auth-service'
import type { AuthStatus, AuthUser } from '../types'

type AuthState = { status: AuthStatus; user: AuthUser | null }

const INITIAL_STATE: AuthState = { status: 'loading', user: null }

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
  const [state, setState] = useState<AuthState>(INITIAL_STATE)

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
      // The provider is re-notified of the same user (for example on tab focus): keep the
      // existing state object so nothing re-renders.
      setState((previous) =>
        previous.status === status && sameUser(previous.user, user) ? previous : { status, user },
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
      signIn: (input) => service.signIn(input),
      signUp: (input) => service.signUp(input),
      signOut: async () => {
        await forgetThisDevice()
        return service.signOut()
      },
      requestPasswordReset: (input) => service.requestPasswordReset(input),
      updatePassword: (input) => service.updatePassword(input),
    }),
    [state, isConfigured, service],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}
