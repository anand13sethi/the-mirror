import { AppError } from '@/lib/errors'
import type { ProfileService } from './profile-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The page does not call it; this is a backstop. */
export const unconfiguredProfileService: ProfileService = {
  getProfile: unconfigured,
  updateDisplayName: unconfigured,
}
