/** The four kinds of personal goal. Three are habits the circle can see; weight is only yours. */
export type GoalKind = 'workout_days' | 'step_days' | 'sleep_nights' | 'weight_kg'

/** The goals other members may see: habits only. */
export type HabitGoalKind = Exclude<GoalKind, 'weight_kg'>

/** A member's one goal. Starts on the day it is set or last changed and ends on `endsOn`. */
export type Goal = {
  kind: GoalKind
  /** Days a week (1 to 7) for a habit; kilograms for the weight goal. */
  target: number
  /** The IST day it started counting, `YYYY-MM-DD`. */
  startsOn: string
  /** The last IST day of the goal, `YYYY-MM-DD`. */
  endsOn: string
}

export type NewGoal = {
  userId: string
  kind: GoalKind
  target: number
  endsOn: string
}

/** Another member's habit goal, as the circle sees it. A body goal is never in this list. */
export type CircleGoal = {
  userId: string
  displayName: string
  kind: HabitGoalKind
  target: number
  endsOn: string
}

/** A private progress photo. `url` is a short-lived signed link, or null when it could not be made. */
export type ProgressPhoto = {
  id: string
  /** The Monday of the week the photo belongs to. */
  weekStart: string
  path: string
  url: string | null
}

/** One post of the signed-in member that was rated, with the averages. Nobody who rated is named. */
export type ReceivedRating = {
  postId: string
  /** When the post was made, an ISO timestamp. */
  postedAt: string
  ratedCount: number
  faceSkin: number
  hair: number
  presentation: number
}

/** One day of the check-ins in the export, for the CSV. */
export type ExportCheckin = {
  day: string
  sleepHours: number | null
  workout: boolean | null
  stepsK: number | null
}

/** The caller's data: the JSON file as text, and the check-ins for the CSV file. */
export type MyDataExport = {
  json: string
  checkins: ExportCheckin[]
}
