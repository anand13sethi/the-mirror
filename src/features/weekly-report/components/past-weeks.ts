import { addDays } from '@/features/checkins'
import type { OwnReportLine } from '../types'

/** How many published weeks Progress reads and shows. */
export const PAST_WEEKS_LIMIT = 52

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

/** The calendar parts of a `YYYY-MM-DD` day, read in UTC so the day never shifts. */
function parts(day: string) {
  const date = new Date(`${day}T00:00:00Z`)
  return { day: date.getUTCDate(), month: date.getUTCMonth(), year: date.getUTCFullYear() }
}

/**
 * The Monday to Sunday range of the week that starts on `weekStart`, written short: "8 to 14 Dec"
 * inside one month, "30 Nov to 6 Dec" across two, and the years are added only when they differ.
 */
export function formatWeekRange(weekStart: string): string {
  const start = parts(weekStart)
  const end = parts(addDays(weekStart, 6))
  if (start.year !== end.year) {
    return `${start.day} ${MONTHS[start.month]} ${start.year} to ${end.day} ${MONTHS[end.month]} ${end.year}`
  }
  if (start.month !== end.month) {
    return `${start.day} ${MONTHS[start.month]} to ${end.day} ${MONTHS[end.month]}`
  }
  return `${start.day} to ${end.day} ${MONTHS[end.month]}`
}

/** One published week: the signed-in member's own numbers only. */
export type PastWeek = {
  weekStart: string
  /** "8 to 14 Dec" */
  range: string
  /** Days with sleep of 7 hours or more. The target is every day (7). */
  sleepDays: number
  /** Days with a workout. The target is 3 or more. */
  workoutDays: number
  /** Days with 8 thousand steps or more. The target is 3 or more. */
  stepsDays: number
  /** Targets hit that week, 0 to 3. */
  targetsHit: number
  /** Consecutive weeks, as stored when that week was published. */
  streak: number
}

/** The caller's own lines as weeks, newest first, at most `limit`. */
export function pastWeeksFrom(
  lines: readonly OwnReportLine[],
  limit: number = PAST_WEEKS_LIMIT,
): PastWeek[] {
  return [...lines]
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .slice(0, limit)
    .map((line) => ({ ...line, range: formatWeekRange(line.weekStart) }))
}
