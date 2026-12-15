import { addDays } from '@/features/checkins'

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

/** "3 weeks", "1 week", or "No streak yet" for zero. */
export function formatStreak(weeks: number): string {
  if (weeks === 0) return 'No streak yet'
  return weeks === 1 ? '1 week' : `${weeks} weeks`
}
