import { TARGETS, type WeekCounts } from './summary'

const WEEK_DAYS = 7

export type WeekRow = {
  key: 'sleep' | 'workout' | 'steps'
  label: string
  /** Short plain-language unit, e.g. "7h+ nights". */
  caption: string
  /** The real count this week. Never capped. */
  count: number
  /** The target, which is also the number of dots. */
  target: number
  /** How the target reads in a full sentence, for screen readers. */
  sentence: string
}

/** The three weekly rows, in order, from the week's counts. */
export function weekRows(counts: WeekCounts): WeekRow[] {
  return [
    {
      key: 'sleep',
      label: 'Sleep',
      caption: `${TARGETS.sleepHours}h+ nights`,
      count: counts.sleepDays,
      target: WEEK_DAYS,
      sentence: `nights with ${TARGETS.sleepHours} hours of sleep or more`,
    },
    {
      key: 'workout',
      label: 'Workout',
      caption: 'Workout days',
      count: counts.workoutDays,
      target: TARGETS.workoutDays,
      sentence: 'days with a workout',
    },
    {
      key: 'steps',
      label: 'Steps',
      caption: `${TARGETS.stepsK}K+ days`,
      count: counts.stepsDays,
      target: TARGETS.stepsDays,
      sentence: `days with ${TARGETS.stepsK} thousand steps or more`,
    },
  ]
}

/** "Target met" or "2 to go": the status in words, so it never rests on colour alone. */
export function rowStatus(row: Pick<WeekRow, 'count' | 'target'>): string {
  return row.count >= row.target ? 'Target met' : `${row.target - row.count} to go`
}
