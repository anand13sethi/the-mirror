import type { BodyCheckin, DailyCheckin } from '@/features/checkins'

/** The daily targets, from the owner's rules. Each one is shown on the Progress screen. */
export const TARGETS = {
  /** Sleep: this many hours or more, every day of the week. */
  sleepHours: 7,
  /** Workout: yes on this many days or more. */
  workoutDays: 3,
  /** Steps: this many thousand or more, on the days needed for `stepsDays`. */
  stepsK: 8,
  stepsDays: 3,
} as const

/** What a missing reading says. A blank is never a zero and never a miss. */
export const NOT_LOGGED = 'Not logged'

export type WeekCounts = {
  /** Days in the week with a saved daily check-in. */
  loggedDays: number
  /** Days with sleep of at least the sleep target. A blank is a miss. */
  sleepDays: number
  /** Days with a yes: a workout answer of yes, or a workout post that day. */
  workoutDays: number
  /** Days with steps of at least the steps target. A blank is a miss. */
  stepsDays: number
}

/**
 * Counts the caller's own days this IST week. Only days inside `weekDays` count, so rows outside
 * the week are ignored. A workout post on a day counts as a yes for that day, once.
 */
export function countWeek({
  daily,
  workoutPostDays,
  weekDays,
}: {
  daily: DailyCheckin[]
  workoutPostDays: string[]
  weekDays: string[]
}): WeekCounts {
  const inWeek = new Set(weekDays)
  const rows = daily.filter((row) => inWeek.has(row.day))
  const workoutDays = new Set([
    ...rows.filter((row) => row.workout === true).map((row) => row.day),
    ...workoutPostDays.filter((day) => inWeek.has(day)),
  ])
  return {
    loggedDays: rows.length,
    sleepDays: rows.filter((row) => row.sleepHours !== null && row.sleepHours >= TARGETS.sleepHours)
      .length,
    workoutDays: workoutDays.size,
    stepsDays: rows.filter((row) => row.stepsK !== null && row.stepsK >= TARGETS.stepsK).length,
  }
}

/** How one target reads on one day. Words always travel with it, so colour is never the only cue. */
export type DayState = 'met' | 'not-met' | 'not-logged' | 'upcoming'

/** One target on one day: its state and a short value to show ("7.5h", "9k", "Yes"), if any. */
export type DayCell = { state: DayState; value: string | null }

/** One day of the week across the three targets. */
export type WeekDay = {
  day: string
  /** "Mon" to "Sun". */
  weekday: string
  isToday: boolean
  sleep: DayCell
  workout: DayCell
  steps: DayCell
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** "Mon" to "Sun" for a `YYYY-MM-DD` day, read in UTC so the day never shifts. */
export function weekdayShort(day: string): string {
  return WEEKDAY_SHORT[new Date(`${day}T00:00:00Z`).getUTCDay()] ?? ''
}

/**
 * Each day of the week against each target, built from the same rows and workout posts `countWeek`
 * reads, so the dots and the counts always agree: the number of `met` days in a column is exactly
 * that target's count. A blank or missing day is `not-logged` (and counts as a miss in the total);
 * a day after `today` is `upcoming`.
 */
export function weekDayStates({
  daily,
  workoutPostDays,
  weekDays,
  today,
}: {
  daily: DailyCheckin[]
  workoutPostDays: string[]
  weekDays: string[]
  today: string
}): WeekDay[] {
  const byDay = new Map(daily.map((row) => [row.day, row]))
  const posts = new Set(workoutPostDays)

  return weekDays.map((day) => {
    const row = byDay.get(day)
    const blank: DayCell = { state: day > today ? 'upcoming' : 'not-logged', value: null }

    const sleep: DayCell =
      row && row.sleepHours !== null
        ? {
            state: row.sleepHours >= TARGETS.sleepHours ? 'met' : 'not-met',
            value: `${row.sleepHours}h`,
          }
        : blank
    const steps: DayCell =
      row && row.stepsK !== null
        ? {
            state: row.stepsK >= TARGETS.stepsK ? 'met' : 'not-met',
            value: `${row.stepsK}k`,
          }
        : blank

    let workout: DayCell = blank
    if (row?.workout === true) workout = { state: 'met', value: 'Yes' }
    else if (posts.has(day)) workout = { state: 'met', value: 'Post' }
    else if (row?.workout === false) workout = { state: 'not-met', value: 'No' }

    return { day, weekday: weekdayShort(day), isToday: day === today, sleep, workout, steps }
  })
}

/** The newest weekly (not baseline) entry, if there is one. */
export function latestWeekly(rows: BodyCheckin[]): BodyCheckin | undefined {
  return rows
    .filter((row) => !row.isJoin)
    .reduce<BodyCheckin | undefined>(
      (newest, row) => (newest === undefined || row.weekStart > newest.weekStart ? row : newest),
      undefined,
    )
}

/** The baseline (join) entry, if it has been saved. */
export function joinBaseline(rows: BodyCheckin[]): BodyCheckin | undefined {
  return rows.find((row) => row.isJoin)
}

/** This week's weekly entry, if it has been saved. */
export function weeklyFor(rows: BodyCheckin[], weekStart: string): BodyCheckin | undefined {
  return rows.find((row) => !row.isJoin && row.weekStart === weekStart)
}

/** A measurement with its unit, or "Not logged" for a blank. Never a zero. */
export function measure(value: number | null, unit: string): string {
  return value === null ? NOT_LOGGED : `${value} ${unit}`
}

/** "Tuesday, 15 December" for a `YYYY-MM-DD` day. Dates are formatted in UTC so the day never shifts. */
export function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

/** "14 Dec" for a `YYYY-MM-DD` day. */
export function formatShortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}
