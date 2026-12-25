import { AppError } from '@/lib/errors'
import type { ReportHistoryService } from './report-history-service'
import type { WeeklyReportService } from './weekly-report-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The cards do not call it; this is a backstop. */
export const unconfiguredWeeklyReportService: WeeklyReportService = {
  latestReport: unconfigured,
  liveStandings: unconfigured,
}

/** Used when Supabase is not configured. The Past weeks card does not call it; this is a backstop. */
export const unconfiguredReportHistoryService: ReportHistoryService = {
  listReports: unconfigured,
}
