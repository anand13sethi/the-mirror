import type { OwnReportLine } from '../types'

/**
 * The seam for Progress's published weeks. It is separate from `WeeklyReportService` so the Home
 * cards keep their own seam. Implementations throw `AppError` with user-safe messages. The database
 * returns only the caller's own line from each report, never the other members'.
 */
export type ReportHistoryService = {
  /** The caller's own line from up to `limit` published reports, newest week first. */
  listOwnWeeks(limit: number): Promise<OwnReportLine[]>
}
