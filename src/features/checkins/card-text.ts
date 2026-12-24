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

const MISS = ' (counts as a miss)'

/** What is about to be saved, for the last look: a blank is named, and said to count as a miss. */
export function reviewSummary(values: {
  sleepHours: number | null
  workout: boolean | null
  stepsK: number | null
}): string {
  const parts = [
    values.sleepHours === null ? `Sleep not logged${MISS}` : `Sleep ${values.sleepHours}h`,
    values.workout === null
      ? `Workout not logged${MISS}`
      : values.workout
        ? 'Worked out'
        : 'No workout',
    values.stepsK === null ? `Steps not logged${MISS}` : `${values.stepsK}K steps`,
  ]
  return `${parts.join(' · ')}. Save for good?`
}
