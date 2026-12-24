/** The signed-in person, as the app sees them. No Supabase types leak out of `services/`. */
export type AuthUser = {
  id: string
  email: string
  /**
   * Shown in the UI only. It comes from user-editable metadata, so it must NEVER be used for
   * authorization decisions (roles and membership come from the database).
   */
  displayName: string
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

/** What happened, as reported by `AuthService.onChange`. */
export type AuthChangeEvent =
  | 'INITIAL'
  | 'SIGNED_IN'
  | 'SIGNED_OUT'
  | 'USER_UPDATED'
  /** The session was just created by a password-reset link. */
  | 'PASSWORD_RECOVERY'

export type SignInInput = { email: string; password: string }
export type SignUpInput = { email: string; password: string; displayName: string }
export type RequestPasswordResetInput = { email: string }
export type UpdatePasswordInput = { password: string }

/**
 * `confirmation_required` is also what an already-registered address gets, so the outcome never
 * reveals whether an account exists.
 */
export type SignUpResult = { status: 'signed_in' } | { status: 'confirmation_required' }
