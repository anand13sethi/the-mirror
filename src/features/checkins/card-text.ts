import type { DailyCheckin } from './types'

/** "Tuesday" for a `YYYY-MM-DD` day, read in UTC so the day never shifts. */
export function weekdayName(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    timeZone: 'UTC',
  })
}

/** What was logged, in words: a blank reads "not logged", never a zero. */
export function savedSummary(saved: DailyCheckin): string[] {
  return [
    saved.sleepHours === null ? 'Sleep not logged' : `Sleep ${saved.sleepHours}h`,
    saved.workout === null ? 'Workout not logged' : saved.workout ? 'Worked out' : 'No workout',
    saved.stepsK === null ? 'Steps not logged' : `${saved.stepsK}K steps`,
  ]
}
