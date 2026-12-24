import { createContext } from 'react'
import type {
  AuthStatus,
  AuthUser,
  RequestPasswordResetInput,
  SignInInput,
  SignUpInput,
  SignUpResult,
  UpdatePasswordInput,
} from '../types'

export type AuthContextValue = {
  status: AuthStatus
  user: AuthUser | null
  /** False when Supabase is not configured: nobody can sign in. */
  isConfigured: boolean
  /**
   * True when this tab's session was created by a password-reset link and the password has not
   * been changed since. Only then may the reset page show its form.
   */
  passwordRecovery: boolean
  signIn: (input: SignInInput) => Promise<void>
  signUp: (input: SignUpInput) => Promise<SignUpResult>
  signOut: () => Promise<void>
  requestPasswordReset: (input: RequestPasswordResetInput) => Promise<void>
  updatePassword: (input: UpdatePasswordInput) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
