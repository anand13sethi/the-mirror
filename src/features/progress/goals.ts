import {
  addDays,
  istWeekDays,
  istWeekStart,
  type BodyCheckin,
  type DailyCheckin,
} from '@/features/checkins'
import { isHabitGoalKind } from './goal-kinds'
import { countWeek, formatShortDay, TARGETS, type WeekCounts } from './summary'
import { bodySeries } from './trends'
import type { Goal, GoalKind, HabitGoalKind } from './types'

export { GOAL_KINDS, isGoalKind, isHabitGoalKind } from './goal-kinds'

/** How long a goal may run, in days after it starts. Matches the database. */
export const GOAL_MAX_DAYS = 366
/** The weight goal's limits in kilograms. Match the database. */
export const WEIGHT_GOAL_MIN_KG = 20
export const WEIGHT_GOAL_MAX_KG = 400

export type GoalKindInfo = {
  kind: GoalKind
  /** The choice's name on the form. */
  label: string
  /** Whether other members can see it. */
  visibleToCircle: boolean
}

export const GOAL_KIND_INFO: Record<GoalKind, GoalKindInfo> = {
  workout_days: { kind: 'workout_days', label: 'Workout days', visibleToCircle: true },
  step_days: { kind: 'step_days', label: 'Step days', visibleToCircle: true },
  sleep_nights: { kind: 'sleep_nights', label: 'Sleep nights', visibleToCircle: true },
  weight_kg: { kind: 'weight_kg', label: 'Weight', visibleToCircle: false },
}

const plural = (count: number, one: string, other: string) =>
  `${count} ${count === 1 ? one : other}`

/** The goal in one sentence, without its end date: "Work out on 4 days a week". */
export function goalSentence(goal: Pick<Goal, 'kind' | 'target'>): string {
  const { kind, target } = goal
  switch (kind) {
    case 'workout_days':
      return `Work out on ${plural(target, 'day', 'days')} a week`
    case 'step_days':
      return `Reach ${TARGETS.stepsK}K steps on ${plural(target, 'day', 'days')} a week`
    case 'sleep_nights':
      return `Sleep ${TARGETS.sleepHours} hours or more on ${plural(target, 'night', 'nights')} a week`
    case 'weight_kg':
      return `Reach ${target} kg`
  }
}

/** "Through 31 Jan", or "Ended 31 Jan" once it is over. */
export function goalPeriod(goal: Pick<Goal, 'endsOn'>, today: string): string {
  return `${goal.endsOn < today ? 'Ended' : 'Through'} ${formatShortDay(goal.endsOn)}`
}

/** The first and last day a new goal may end on, from today. */
export function goalEndBounds(today: string): { min: string; max: string } {
  return { min: today, max: addDays(today, GOAL_MAX_DAYS) }
}

/** A suggested end date for a new goal: four weeks from today. */
export function defaultGoalEnd(today: string): string {
  return addDays(today, 28)
}

/** What is wrong with a form's values, in a sentence, or null when they are fine. */
export function goalProblem(
  input: { kind: GoalKind; target: number | null; endsOn: string },
  today: string,
): string | null {
  const { target, kind } = input
  if (target === null || Number.isNaN(target)) {
    return kind === 'weight_kg' ? 'Enter a weight in kilograms.' : 'Choose how many days a week.'
  }
  if (kind === 'weight_kg') {
    if (target < WEIGHT_GOAL_MIN_KG || target > WEIGHT_GOAL_MAX_KG) {
      return `Use a weight between ${WEIGHT_GOAL_MIN_KG} and ${WEIGHT_GOAL_MAX_KG} kg.`
    }
  } else if (!Number.isInteger(target) || target < 1 || target > 7) {
    return 'Choose between 1 and 7 days a week.'
  }
  const { min, max } = goalEndBounds(today)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.endsOn)) return 'Choose an end date.'
  if (input.endsOn < min) return 'Choose an end date that is today or later.'
  if (input.endsOn > max) return 'Choose an end date within a year.'
  return null
}

function countFor(kind: HabitGoalKind, counts: WeekCounts): number {
  switch (kind) {
    case 'workout_days':
      return counts.workoutDays
    case 'step_days':
      return counts.stepsDays
    case 'sleep_nights':
      return counts.sleepDays
  }
}

export type GoalWeek = { weekStart: string; count: number; met: boolean }

export type HabitGoalProgress = {
  /** This week so far, or null once the goal has ended. */
  thisWeek: GoalWeek | null
  /** Whole weeks since the goal began, oldest first. */
  finished: GoalWeek[]
  /** How many of those weeks reached the target. */
  hit: number
  /** Whole days left, today included, or 0 once it has ended. */
  daysLeft: number
  ended: boolean
}

/**
 * Progress against a habit goal, from the caller's own days. A week counts when it is whole (the
 * goal had begun by its Monday and the week is over, or the goal ended in it) and reaches the
 * target; the week in progress is shown as "so far" and is never counted as a miss. A day with
 * nothing logged counts as not reaching the target, as it does for the weekly targets.
 */
export function habitGoalProgress({
  goal,
  daily,
  workoutPostDays,
  today,
}: {
  goal: Goal
  daily: readonly DailyCheckin[]
  workoutPostDays: readonly string[]
  today: string
}): HabitGoalProgress {
  const kind = goal.kind
  if (!isHabitGoalKind(kind)) throw new Error('Not a habit goal.')
  const ended = goal.endsOn < today
  const weekOf = (weekStart: string): GoalWeek => {
    const counts = countWeek({
      daily: [...daily],
      workoutPostDays: [...workoutPostDays],
      weekDays: istWeekDays(weekStart),
    })
    const count = countFor(kind, counts)
    return { weekStart, count, met: count >= goal.target }
  }

  const last = ended ? goal.endsOn : addDays(today, -1)
  const finished: GoalWeek[] = []
  for (
    let weekStart = istWeekStart(goal.startsOn);
    weekStart <= last;
    weekStart = addDays(weekStart, 7)
  ) {
    const weekEnd = addDays(weekStart, 6)
    if (weekStart < goal.startsOn) continue // the week it began in was already under way
    if (weekEnd > last && !ended) continue // the week in progress
    finished.push(weekOf(weekStart))
  }
  const currentWeek = istWeekStart(today)
  return {
    thisWeek: ended ? null : weekOf(currentWeek),
    finished,
    hit: finished.filter((week) => week.met).length,
    daysLeft: ended
      ? 0
      : Math.round((Date.parse(goal.endsOn) - Date.parse(today)) / 86_400_000) + 1,
    ended,
  }
}

export type WeightGoalProgress = {
  /** The first weight on record, or null when none is. */
  start: number | null
  /** The newest weight, or null when none is. */
  latest: number | null
  target: number
  /** How far from the target, in kilograms, always positive. Null without a weight. */
  away: number | null
  /** Which side of the target the latest weight is on. Null without a weight. */
  side: 'above' | 'below' | 'at' | null
  /** The share of the way from the first weight to the target, 0 to 1. Null without two weights. */
  fraction: number | null
}

/**
 * Progress against the weight goal, from the caller's own body check-ins. The words are neutral:
 * a weight is above or below the target, not good or bad.
 */
export function weightGoalProgress(
  rows: readonly BodyCheckin[],
  goal: Pick<Goal, 'target'>,
): WeightGoalProgress {
  const series = bodySeries(rows, 'weight')
  const first = series[0]?.value ?? null
  const latest = series[series.length - 1]?.value ?? null
  const target = goal.target
  if (latest === null) {
    return { start: first, latest, target, away: null, side: null, fraction: null }
  }
  const gap = Math.round((latest - target) * 10) / 10
  let fraction: number | null = null
  if (first !== null && series.length > 1) {
    fraction =
      first === target
        ? gap === 0
          ? 1
          : 0
        : Math.min(1, Math.max(0, (latest - first) / (target - first)))
  }
  return {
    start: first,
    latest,
    target,
    away: Math.abs(gap),
    side: gap === 0 ? 'at' : gap > 0 ? 'above' : 'below',
    fraction,
  }
}

/** The weight goal's position in words: "2.7 kg above your target". */
export function weightGoalWords(progress: WeightGoalProgress): string {
  if (progress.latest === null) return 'Log your weight to see how far you are'
  if (progress.side === 'at') return 'At your target'
  return `${progress.away?.toFixed(1)} kg ${progress.side} your target`
}

/** The line under the goal choices when the weight goal is picked. */
export function weightGoalWordsHint(): string {
  return 'Only you can see a weight goal. It never appears anywhere else.'
}
