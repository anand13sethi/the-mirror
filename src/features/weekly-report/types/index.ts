/**
 * One member's line in a published week. The counts are days in the IST week (Monday to Sunday);
 * the streak is consecutive qualifying weeks ending at that week. Names only, never an email.
 */
export type ReportMember = {
  userId: string
  displayName: string
  /** Days with sleep of 7 hours or more. The target is every day of the week (7). */
  sleepDays: number
  /** Days with a workout yes (or a workout post). The target is 3 or more. */
  workoutDays: number
  /** Days with steps of 8 thousand or more. The target is 3 or more. */
  stepsDays: number
  /** Targets hit this week, 0 to 3. */
  targetsHit: number
  /** The weekly score, a whole percentage from 0 to 100. */
  score: number
  /** Consecutive weeks, counting back from this week, with the workout and steps targets hit. */
  streak: number
}

/** The most recently published weekly report. */
export type LatestReport = {
  /** The Monday that starts the week, `YYYY-MM-DD`. */
  weekStart: string
  /** When the snapshot was stored (ISO timestamp). */
  publishedAt: string
  members: ReportMember[]
}

/**
 * A member's body change for the week. Null means "not logged" (a missing reading), never a miss.
 * The weekly change is against last Monday's entry (the join baseline for the first week); the
 * overall change is against the join baseline.
 */
export type BodyChange = {
  userId: string
  displayName: string
  weightWeeklyKg: number | null
  waistWeeklyCm: number | null
  bodyFatWeeklyPct: number | null
  weightOverallKg: number | null
  waistOverallCm: number | null
  bodyFatOverallPct: number | null
}
