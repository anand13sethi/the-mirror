import { addDays, istWeekDays, istWeekStart, type DailyCheckin } from '@/features/checkins'
import { formatWeekRange, type PastWeek } from '@/features/weekly-report'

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

/** How many weeks the check-in history list shows, the current one included. */
export const HISTORY_WEEKS = 8

export type WeekStatus = 'complete' | 'in-progress' | 'incomplete'

/** One week of the check-in history, with every gap written out. */
export type HistoryWeek = {
  weekStart: string
  /** "8 to 14 Dec" */
  range: string
  status: WeekStatus
  statusLabel: 'Complete' | 'In progress' | 'Incomplete'
  /** Days with a saved check-in. */
  loggedDays: number
  /** Past days with no check-in, as "Tue". Today is never here: it is still open. */
  missingDays: string[]
  /** Days with a check-in that has a blank field, as "Fri". */
  blankDays: string[]
  /** The whole status line in words, e.g. "2 days not logged: Tue, Sun." */
  detail: string
  /** The published report line for the week (own numbers only), if the week has been published. */
  report: Pick<PastWeek, 'targetsHit' | 'streak' | 'sleepDays' | 'workoutDays' | 'stepsDays'> | null
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

function weekdayOf(day: string): string {
  return WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()] ?? ''
}

/**
 * The recent weeks of check-ins, newest first, from the caller's own daily rows and published
 * report lines. A past week is Complete when every day since the person started is logged and
 * Incomplete otherwise, and the missing days are named. The current week is In progress, and a
 * day that is not over yet (today) is never called missing. Days before the person's first
 * check-in are not missing either: they had not started. Blank fields inside a saved day are
 * listed too, but do not make a week incomplete.
 */
export function historyWeeks({
  rows,
  today,
  reports = [],
  limit = HISTORY_WEEKS,
}: {
  rows: readonly DailyCheckin[]
  today: string
  reports?: readonly PastWeek[]
  limit?: number
}): HistoryWeek[] {
  const byDay = new Map(rows.map((row) => [row.day, row]))
  const published = new Map(reports.map((report) => [report.weekStart, report]))
  const currentStart = istWeekStart(today)
  const firstRow = rows.reduce<string | null>(
    (first, row) => (first === null || row.day < first ? row.day : first),
    null,
  )
  const firstReport = reports.reduce<string | null>(
    (first, report) => (first === null || report.weekStart < first ? report.weekStart : first),
    null,
  )
  // The day the person started: nothing before it counts as missed. With no data at all there is
  // no such day, and nothing is missed yet.
  const startDay = [firstRow, firstReport].reduce<string | null>(
    (first, day) => (day !== null && (first === null || day < first) ? day : first),
    null,
  )

  // Never go back past the first week with any data: the weeks before it are not "missed".
  const oldest = addDays(currentStart, -7 * (limit - 1))
  const earliestWeek = startDay === null ? currentStart : istWeekStart(startDay)
  const lastStart = earliestWeek > oldest ? earliestWeek : oldest

  const weeks: HistoryWeek[] = []
  for (let weekStart = currentStart; weekStart >= lastStart; weekStart = addDays(weekStart, -7)) {
    const days = istWeekDays(weekStart)
    const eligible = days.filter((day) => day <= today && startDay !== null && day >= startDay)
    const missing = eligible.filter((day) => day < today && !byDay.has(day))
    const pendingToday = eligible.includes(today) && !byDay.has(today)
    const blank = days.filter((day) => {
      const row = byDay.get(day)
      return (
        row !== undefined &&
        (row.sleepHours === null || row.workout === null || row.stepsK === null)
      )
    })
    const loggedDays = days.filter((day) => byDay.has(day)).length
    const current = weekStart === currentStart

    const status: WeekStatus = current
      ? 'in-progress'
      : missing.length === 0
        ? 'complete'
        : 'incomplete'
    const statusLabel = {
      complete: 'Complete',
      'in-progress': 'In progress',
      incomplete: 'Incomplete',
    }[status] as HistoryWeek['statusLabel']

    const sentences: string[] = []
    if (missing.length > 0) {
      sentences.push(
        `${missing.length} ${plural(missing.length, 'day', 'days')} not logged: ${missing.map(weekdayOf).join(', ')}.`,
      )
    }
    if (current) {
      if (loggedDays === 0) sentences.unshift('Nothing logged yet this week.')
      else if (missing.length === 0) sentences.push('Every day so far is logged.')
      if (pendingToday && loggedDays > 0) sentences.push('Today is not logged yet.')
    } else if (missing.length === 0) {
      sentences.push(
        eligible.length === 7 ? 'All 7 days logged.' : 'Every day since you started is logged.',
      )
    }
    if (blank.length > 0) {
      sentences.push(
        `${blank.length} ${plural(blank.length, 'day has a blank field', 'days have a blank field')}: ${blank.map(weekdayOf).join(', ')}.`,
      )
    }

    const report = published.get(weekStart)
    weeks.push({
      weekStart,
      range: formatWeekRange(weekStart),
      status,
      statusLabel,
      loggedDays,
      missingDays: missing.map(weekdayOf),
      blankDays: blank.map(weekdayOf),
      detail: sentences.join(' '),
      report: report
        ? {
            targetsHit: report.targetsHit,
            streak: report.streak,
            sleepDays: report.sleepDays,
            workoutDays: report.workoutDays,
            stepsDays: report.stepsDays,
          }
        : null,
    })
  }
  return weeks
}
