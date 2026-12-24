import type { LatestReport, LiveMember } from '../types'

/**
 * The seam between the UI and the database for the weekly report. Implementations throw `AppError`
 * with user-safe messages. The database decides who may read what (members and the Ghost only);
 * these calls only ask.
 */
export type WeeklyReportService = {
  /** The most recently published report, or null when none is published yet. */
  latestReport(): Promise<LatestReport | null>
  /** Every member's counts for the current IST week so far, counted by the database. */
  liveStandings(): Promise<LiveMember[]>
}
