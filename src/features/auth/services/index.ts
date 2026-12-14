import { isSupabaseConfigured } from '@/config/env'
import type { AuthService } from './auth-service'
import { supabaseAuthService } from './supabase-auth-service'
import { unconfiguredAuthService } from './unconfigured-auth-service'

export type { AuthService } from './auth-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const authService: AuthService = isSupabaseConfigured
  ? supabaseAuthService
  : unconfiguredAuthService
