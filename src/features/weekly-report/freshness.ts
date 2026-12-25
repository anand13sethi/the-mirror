import { addDays, CHECKIN_CLOSES_AT_MINUTE, istDayStart } from '@/features/checkins'
import { CIRCLE_STALE_MS } from '@/lib/query/stale-times'

/** The database publishes at 23:55 IST; a little longer lets the snapshot land before anyone asks. */
const PUBLISH_GRACE_MS = 2 * 60_000

/** The instant the report after the one for `weekStart` is published: the Sunday a week later, 23:55 IST. */
export function nextReportDueAt(weekStart: string): number {
  return Date.parse(istDayStart(addDays(weekStart, 13))) + CHECKIN_CLOSES_AT_MINUTE * 60_000
}

/**
 * How long a report just read stays fresh. A report only changes when the next one is published, so
 * what is read stays fresh until then. This is measured from the newest report's own week, so a read
 * made just before publishing (which returns the previous week) is already stale. With nothing
 * published, or a publish that is late, it asks again every few minutes.
 */
export function reportStaleTime(
  newest: { weekStart: string } | null | undefined,
  readAt: number,
): number {
  if (!newest) return CIRCLE_STALE_MS
  const fresh = nextReportDueAt(newest.weekStart) + PUBLISH_GRACE_MS - readAt
  return fresh > 0 ? fresh : CIRCLE_STALE_MS
}
