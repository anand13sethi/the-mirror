import { AppError } from '@/lib/errors'
import type { WeeklyReportService } from './weekly-report-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The cards do not call it; this is a backstop. */
export const unconfiguredWeeklyReportService: WeeklyReportService = {
  latestReport: unconfigured,
  bodyChanges: unconfigured,
}
