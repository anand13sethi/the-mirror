import { addDays, type DailyCheckin } from '@/features/checkins'

/** How far back the check-in history reaches, in days. */
export const HISTORY_DAYS = 365

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const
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

/** The first and last IST day the history reads: today and the 365 days before it. */
export function historyWindow(today: string): { from: string; to: string } {
  return { from: addDays(today, -HISTORY_DAYS), to: today }
}

/** "Tue 15 Dec" for a `YYYY-MM-DD` day. Read in UTC so the day never shifts. */
export function formatHistoryDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`
}

/** "7 hours", "7.5 hours", or "Sleep not logged" for a blank. Never zero for a blank. */
export function sleepLabel(hours: number | null): string {
  if (hours === null) return 'Sleep not logged'
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
}

/** "Yes", "No", or "Not logged" for a blank. */
export function workoutHistoryLabel(workout: boolean | null): string {
  if (workout === null) return 'Not logged'
  return workout ? 'Yes' : 'No'
}

/** "8k", "8.5k", or "Not logged" for a blank. */
export function stepsHistoryLabel(stepsK: number | null): string {
  if (stepsK === null) return 'Not logged'
  return `${stepsK}k`
}

/** One row of the check-in history, already in words. */
export type HistoryRow = {
  day: string
  date: string
  sleep: string
  workout: string
  steps: string
}

/**
 * The history rows for the caller: only the days inside the 365-day window, newest first. Rows
 * outside the window are dropped. The rows are the caller's own, because the service reads only
 * the caller's `daily_checkins`.
 */
export function checkinHistory(rows: readonly DailyCheckin[], today: string): HistoryRow[] {
  const { from, to } = historyWindow(today)
  return rows
    .filter((row) => row.day >= from && row.day <= to)
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((row) => ({
      day: row.day,
      date: formatHistoryDay(row.day),
      sleep: sleepLabel(row.sleepHours),
      workout: workoutHistoryLabel(row.workout),
      steps: stepsHistoryLabel(row.stepsK),
    }))
}
