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

export const NOT_LOGGED = 'not logged'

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

/** A measurement with its unit, or "not logged" for a blank. Never a zero. */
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
