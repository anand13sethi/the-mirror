import type { AuthChangeEvent, AuthUser, SignInInput, SignUpInput, SignUpResult } from '../types'

/**
 * The seam between the UI and the identity provider. Implementations throw `AppError` with
 * user-safe messages. Session changes are reported through `onChange`, which is the only way the
 * app learns who is signed in (sign-in and sign-out resolve first, state follows).
 */
export type AuthService = {
  signIn(input: SignInInput): Promise<void>
  signUp(input: SignUpInput): Promise<SignUpResult>
  signOut(): Promise<void>
  /**
   * Subscribes to session changes. Emits `INITIAL` exactly once per subscription (with the
   * current user or null), then later changes. Returns an unsubscribe function.
   */
  onChange(callback: (event: AuthChangeEvent, user: AuthUser | null) => void): () => void
}
