import { createContext } from 'react'
import type { AuthStatus, AuthUser, SignInInput, SignUpInput, SignUpResult } from '../types'

export type AuthContextValue = {
  status: AuthStatus
  user: AuthUser | null
  /** False when Supabase is not configured: nobody can sign in. */
  isConfigured: boolean
  signIn: (input: SignInInput) => Promise<void>
  signUp: (input: SignUpInput) => Promise<SignUpResult>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
