import type { User } from '@supabase/supabase-js'
import { getSupabase } from '@/lib/supabase/client'
import type { AuthUser } from '../types'
import type { AuthService } from './auth-service'
import {
  isAlreadyRegistered,
  toPasswordUpdateError,
  toSignInError,
  toSignUpError,
} from './auth-errors'
import { toAppError, type AppError } from '@/lib/errors'

/** Maps a Supabase user to ours. The display name falls back to "Member": an email never shows. */
export function toAuthUser(user: User | null | undefined): AuthUser | null {
  if (!user) return null
  const email = user.email ?? ''
  const metadata: unknown = user.user_metadata
  const raw =
    typeof metadata === 'object' && metadata !== null
      ? (metadata as Record<string, unknown>).display_name
      : undefined
  const fromMetadata = typeof raw === 'string' ? raw.trim() : ''
  const displayName = fromMetadata || 'Member'
  return { id: user.id, email, displayName }
}

type SupabaseAuth = ReturnType<typeof getSupabase>['auth']

/**
 * Signs out of this device only. supabase-js clears the stored session first and only then sends
 * `POST /logout?scope=local` to revoke the refresh token, so offline the call still comes back
 * with a network error even though the device is already signed out. Rather than trust that
 * ordering, a network-class error is accepted only after confirming the stored session really is
 * gone (`getSession()` reads storage and is safe here: this is not inside an auth callback). Any
 * other error is thrown.
 */
async function signOutLocally(auth: SupabaseAuth): Promise<void> {
  let failure: AppError
  try {
    const { error } = await auth.signOut({ scope: 'local' })
    if (!error) return
    failure = toAppError(error)
  } catch (thrown) {
    failure = toAppError(thrown)
  }
  if (failure.code !== 'network') throw failure
  try {
    const { data, error } = await auth.getSession()
    if (!error && !data.session) return
  } catch {
    // Can't confirm: report the original failure below.
  }
  throw failure
}

export const supabaseAuthService: AuthService = {
  async signIn({ email, password }) {
    try {
      const { error } = await getSupabase().auth.signInWithPassword({ email, password })
      if (error) throw error
    } catch (error) {
      throw toSignInError(error)
    }
  },

  async signUp({ email, password, displayName }) {
    try {
      const { data, error } = await getSupabase().auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
          // Lands on the login page; with PKCE the session is only created on the browser that
          // started the sign-up, so elsewhere the person simply signs in.
          emailRedirectTo: `${window.location.origin}/login?verified=1`,
        },
      })
      if (error) throw error
      return data.session ? { status: 'signed_in' } : { status: 'confirmation_required' }
    } catch (error) {
      if (isAlreadyRegistered(error)) return { status: 'confirmation_required' }
      throw toSignUpError(error)
    }
  },

  async requestPasswordReset({ email }) {
    try {
      const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
        // The link opens the reset page, where supabase-js exchanges its code for a session.
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async updatePassword({ password }) {
    try {
      const { error } = await getSupabase().auth.updateUser({ password })
      if (error) throw error
    } catch (error) {
      throw toPasswordUpdateError(error)
    }
  },

  async signOut() {
    const { auth } = getSupabase()
    try {
      const { error } = await auth.signOut()
      if (error) throw error
    } catch (error) {
      const failure = toAppError(error)
      if (failure.code !== 'network') throw failure
      // Offline: revoking the session on the server isn't possible right now, but this device
      // can still forget it. The server-side session stays valid until it expires or is revoked
      // later; clearing the local one is what signs the person out here.
      await signOutLocally(auth)
    }
  },

  onChange(callback) {
    // The callback must stay synchronous and must never await another Supabase call: the client
    // holds an internal lock while it runs, so awaiting one here deadlocks.
    const { data } = getSupabase().auth.onAuthStateChange((event, session) => {
      switch (event) {
        case 'INITIAL_SESSION':
          callback('INITIAL', toAuthUser(session?.user))
          break
        case 'SIGNED_IN':
          callback('SIGNED_IN', toAuthUser(session?.user))
          break
        case 'SIGNED_OUT':
          callback('SIGNED_OUT', null)
          break
        case 'USER_UPDATED':
          callback('USER_UPDATED', toAuthUser(session?.user))
          break
        case 'PASSWORD_RECOVERY':
          callback('PASSWORD_RECOVERY', toAuthUser(session?.user))
          break
        default:
          // TOKEN_REFRESHED (same user) and MFA events change nothing here.
          break
      }
    })
    return () => data.subscription.unsubscribe()
  },
}
