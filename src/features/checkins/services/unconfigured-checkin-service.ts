import { AppError } from '@/lib/errors'
import type { CheckinService } from './checkin-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The screens do not call it; this is a backstop. */
export const unconfiguredCheckinService: CheckinService = {
  listDailyCheckins: unconfigured,
  listWorkoutPostDays: unconfigured,
  listBodyCheckins: unconfigured,
  listCheckedInToday: unconfigured,
  saveDailyCheckin: unconfigured,
  saveBodyCheckin: unconfigured,
}
