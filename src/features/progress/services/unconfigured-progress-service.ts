import { AppError } from '@/lib/errors'
import type { ProgressService } from './progress-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The screens do not call it; this is a backstop. */
export const unconfiguredProgressService: ProgressService = {
  getGoal: unconfigured,
  saveGoal: unconfigured,
  deleteGoal: unconfigured,
  listCircleGoals: unconfigured,
  listPhotos: unconfigured,
  addPhoto: unconfigured,
  deletePhoto: unconfigured,
  listReceivedRatings: unconfigured,
  exportMyData: unconfigured,
}
