import type { BodyChange, LatestReport } from '../types'

/**
 * The seam between the UI and the database for the weekly report. Implementations throw `AppError`
 * with user-safe messages. The database decides who may read what (members and the Ghost only);
 * these calls only ask.
 */
export type WeeklyReportService = {
  /** The most recently published report, or null when none is published yet. */
  latestReport(): Promise<LatestReport | null>
  /** Body changes for the week that starts on `weekStart`, read live. */
  bodyChanges(weekStart: string): Promise<BodyChange[]>
}
