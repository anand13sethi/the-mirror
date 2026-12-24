import { addDays, istWeekDays, istWeekStart, type DailyCheckin } from '@/features/checkins'
import type { HistoryWeek } from './history'
import type { DayWindow } from './ranges'
import { TARGETS, weekDayStates, type DayState } from './summary'

/** How one cell of a week grid reads. `outside` is a day before the range begins: drawn as nothing. */
export type GridState = DayState | 'outside'

export type WorkoutWeek = {
  weekStart: string
  days: { day: string; state: GridState }[]
  /** Days with a workout (a yes, or a workout post). */
  count: number
  /** Days in the window, not in the future. */
  inRange: number
}

/**
 * The workout days of every week the window touches, one column per week, built from the same
 * rule as the week's count (`weekDayStates`): a yes or a workout post is met, a no is not met, and
 * a day with no check-in is not logged. A day after today is upcoming; a day before the window is
 * outside it.
 */
export function workoutWeeks(
  rows: readonly DailyCheckin[],
  postDays: readonly string[],
  window: DayWindow,
  today: string,
): WorkoutWeek[] {
  const daily = [...rows]
  const workoutPostDays = [...postDays]
  const weeks: WorkoutWeek[] = []
  for (
    let weekStart = istWeekStart(window.from);
    weekStart <= window.to;
    weekStart = addDays(weekStart, 7)
  ) {
    const states = weekDayStates({
      daily,
      workoutPostDays,
      weekDays: istWeekDays(weekStart),
      today,
    })
    const days = states.map((entry): { day: string; state: GridState } => ({
      day: entry.day,
      state:
        entry.day < window.from || entry.day > window.to
          ? entry.day > today
            ? 'upcoming'
            : 'outside'
          : entry.workout.state,
    }))
    weeks.push({
      weekStart,
      days,
      count: days.filter((entry) => entry.state === 'met').length,
      inRange: days.filter((entry) => entry.state !== 'outside' && entry.state !== 'upcoming')
        .length,
    })
  }
  return weeks
}

export type TargetKey = 'sleep' | 'workout' | 'steps'

/** One past week of the strip: whether each target was hit, from the published report. */
export type PastWeekMarks = {
  weekStart: string
  range: string
  marks: Record<TargetKey, GridState>
  /** The week's published line in words, or why there is none. */
  detail: string
  streak: number | null
}

/**
 * A mark per target for each week, oldest first. A week with a published report is met or not
 * met against the weekly targets (sleep every night, workout and steps on three days). A week
 * with no report is not logged, except the one still in progress, which is upcoming.
 */
export function pastWeekMarks(weeks: readonly HistoryWeek[]): PastWeekMarks[] {
  return [...weeks].reverse().map((week) => {
    const report = week.report
    if (report === null) {
      const state: GridState = week.status === 'in-progress' ? 'upcoming' : 'not-logged'
      return {
        weekStart: week.weekStart,
        range: week.range,
        marks: { sleep: state, workout: state, steps: state },
        detail:
          week.status === 'in-progress'
            ? 'In progress, published on Sunday night.'
            : 'No report was published.',
        streak: null,
      }
    }
    const met = (hit: boolean): GridState => (hit ? 'met' : 'not-met')
    return {
      weekStart: week.weekStart,
      range: week.range,
      marks: {
        sleep: met(report.sleepDays >= 7),
        workout: met(report.workoutDays >= TARGETS.workoutDays),
        steps: met(report.stepsDays >= TARGETS.stepsDays),
      },
      detail: `${report.targetsHit} of 3 targets. Sleep ${report.sleepDays} of 7 nights, workouts ${report.workoutDays}, steps ${report.stepsDays}.`,
      streak: report.streak,
    }
  })
}
