import { AppError } from '@/lib/errors'
import type { AuthService } from './auth-service'

/** Used when Supabase is not configured: nobody can sign in, and nothing throws on startup. */
export const unconfiguredAuthService: AuthService = {
  signIn: () => Promise.reject(new AppError('unconfigured')),
  signUp: () => Promise.reject(new AppError('unconfigured')),
  signOut: () => Promise.reject(new AppError('unconfigured')),
  requestPasswordReset: () => Promise.reject(new AppError('unconfigured')),
  updatePassword: () => Promise.reject(new AppError('unconfigured')),
  onChange(callback) {
    let active = true
    queueMicrotask(() => {
      if (active) callback('INITIAL', null)
    })
    return () => {
      active = false
    }
  },
}
