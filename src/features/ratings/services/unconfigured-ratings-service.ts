import { AppError } from '@/lib/errors'
import type { RatingsService } from './ratings-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The ratings do not call it; this is a backstop. */
export const unconfiguredRatingsService: RatingsService = {
  getSummary: unconfigured,
  getSummaries: unconfigured,
  ratePost: unconfigured,
  listPending: unconfigured,
}
