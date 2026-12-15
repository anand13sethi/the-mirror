/** A saved daily check-in. Blank fields are `null`, never zero. */
export type DailyCheckin = {
  id: string
  /** The IST calendar day, `YYYY-MM-DD`. */
  day: string
  /** Hours of sleep that ended that morning. */
  sleepHours: number | null
  workout: boolean | null
  /** Steps in thousands. */
  stepsK: number | null
}

/** A saved body check-in. `isJoin` marks the one-off baseline. */
export type BodyCheckin = {
  id: string
  /** The Monday that starts the IST week, `YYYY-MM-DD`. */
  weekStart: string
  isJoin: boolean
  weightKg: number | null
  waistCm: number | null
  bodyFatPct: number | null
}

export type NewDailyCheckin = {
  userId: string
  day: string
  sleepHours: number | null
  workout: boolean | null
  stepsK: number | null
}

export type NewBodyCheckin = {
  userId: string
  weekStart: string
  isJoin: boolean
  weightKg: number | null
  waistCm: number | null
  bodyFatPct: number | null
}
