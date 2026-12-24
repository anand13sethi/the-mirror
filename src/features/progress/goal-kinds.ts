import type { GoalKind, HabitGoalKind } from './types'

export const GOAL_KINDS: readonly GoalKind[] = [
  'workout_days',
  'step_days',
  'sleep_nights',
  'weight_kg',
]

export function isGoalKind(value: unknown): value is GoalKind {
  return GOAL_KINDS.some((kind) => kind === value)
}

export function isHabitGoalKind(value: unknown): value is HabitGoalKind {
  return isGoalKind(value) && value !== 'weight_kg'
}
