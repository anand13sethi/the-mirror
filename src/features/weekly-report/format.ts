import { addDays } from '@/features/checkins'

/** What a missing reading shows. A blank is never a zero and never a miss. */
export const NOT_LOGGED = 'not logged'

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** "2 Nov to 8 Nov" for the Monday that starts a week. Dates are formatted in UTC so the day never shifts. */
export function weekLabel(weekStart: string): string {
  const sunday = addDays(weekStart, 6)
  return `${SHORT_DAY.format(new Date(`${weekStart}T00:00:00Z`))} to ${SHORT_DAY.format(new Date(`${sunday}T00:00:00Z`))}`
}

/**
 * A body change with its unit, signed, to one decimal place. `null` (not logged) stays "not
 * logged". A change that rounds to zero shows as "0.0", with no sign.
 * `suffix` includes any space before the unit, so percentages read "-0.5%".
 */
export function formatChange(value: number | null, suffix: string): string {
  if (value === null) return NOT_LOGGED
  const rounded = Math.round(value * 10) / 10
  if (rounded === 0) return `0.0${suffix}`
  const sign = rounded > 0 ? '+' : '-'
  return `${sign}${Math.abs(rounded).toFixed(1)}${suffix}`
}

/** "3 weeks", "1 week", or "No streak yet" for zero. */
export function formatStreak(weeks: number): string {
  if (weeks === 0) return 'No streak yet'
  return weeks === 1 ? '1 week' : `${weeks} weeks`
}
