import type {
  AuthChangeEvent,
  AuthUser,
  RequestPasswordResetInput,
  SignInInput,
  SignUpInput,
  SignUpResult,
  UpdatePasswordInput,
} from '../types'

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
   * Emails a link that opens the reset page. The outcome must not depend on whether an account
   * exists for the address, so the form shows the same message whatever this resolves or rejects
   * with.
   */
  requestPasswordReset(input: RequestPasswordResetInput): Promise<void>
  /**
   * Sets a new password for the current session. On the reset page that session is the one the
   * reset link created, so this only succeeds for someone who opened the link in this browser.
   */
  updatePassword(input: UpdatePasswordInput): Promise<void>
  /**
   * Subscribes to session changes. Emits `INITIAL` exactly once per subscription (with the
   * current user or null), then later changes. Returns an unsubscribe function.
   */
  onChange(callback: (event: AuthChangeEvent, user: AuthUser | null) => void): () => void
}
