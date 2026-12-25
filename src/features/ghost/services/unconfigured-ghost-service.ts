import { AppError } from '@/lib/errors'
import type { GhostService } from './ghost-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The console does not call it; this is a backstop. */
export const unconfiguredGhostService: GhostService = {
  listMembers: unconfigured,
  listWaiting: unconfigured,
  listRecentPosts: unconfigured,
  listOverview: unconfigured,
  listMissedWeeks: unconfigured,
  listActions: unconfigured,
  admit: unconfigured,
  remove: unconfigured,
  deletePost: unconfigured,
  publishMissedReport: unconfigured,
}
