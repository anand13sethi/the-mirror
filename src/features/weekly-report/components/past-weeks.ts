import { addDays } from '@/features/checkins'
import type { LatestReport } from '../types'

/** How many published weeks the Past weeks card reads and shows. */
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

/** One week in the Past weeks card: the signed-in member's own numbers only. */
export type PastWeek = {
  weekStart: string
  /** "8 to 14 Dec" */
  range: string
  /** Targets hit that week, 0 to 3. */
  targetsHit: number
  /** Consecutive weeks, as stored when that week was published. */
  streak: number
}

/**
 * The caller's own line from each published report, newest week first, at most `limit` weeks. A
 * week in which the caller has no line is skipped. No other member's numbers leave this function.
 */
export function ownPastWeeks(
  reports: readonly LatestReport[],
  userId: string,
  limit: number = PAST_WEEKS_LIMIT,
): PastWeek[] {
  return [...reports]
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    .flatMap((report) => {
      const own = report.members.find((member) => member.userId === userId)
      if (!own) return []
      return [
        {
          weekStart: report.weekStart,
          range: formatWeekRange(report.weekStart),
          targetsHit: own.targetsHit,
          streak: own.streak,
        },
      ]
    })
    .slice(0, limit)
}
