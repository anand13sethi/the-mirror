import type { LatestReport } from '../types'

/**
 * The seam for the Past weeks card: the published reports, newest first. It is separate from
 * `WeeklyReportService` so the Home cards keep their own seam. Implementations throw `AppError`
 * with user-safe messages, and the database decides who may read the reports.
 */
export type ReportHistoryService = {
  /** Up to `limit` published reports, newest week first. Each one holds every member's line. */
  listReports(limit: number): Promise<LatestReport[]>
}
