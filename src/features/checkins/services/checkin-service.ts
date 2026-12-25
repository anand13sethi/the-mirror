import type {
  BodyCheckin,
  CheckedInMember,
  DailyCheckin,
  NewBodyCheckin,
  NewDailyCheckin,
} from '../types'

/**
 * The seam between the UI and the database for check-ins. Implementations throw `AppError` with
 * user-safe messages. The database decides what may be saved (today only until 23:55 IST, once, no edits); these
 * calls only ask. Reads return the signed-in person's own rows only.
 */
export type CheckinService = {
  /** Own daily check-ins whose day is from `from` to `to` (both `YYYY-MM-DD`, inclusive). */
  listDailyCheckins(userId: string, from: string, to: string): Promise<DailyCheckin[]>
  /** The IST days, from `from` to `to`, on which the person posted a workout update. */
  listWorkoutPostDays(userId: string, from: string, to: string): Promise<string[]>
  /** Own body check-ins, the baseline and the weekly ones, newest week first. */
  listBodyCheckins(userId: string): Promise<BodyCheckin[]>
  /** Each member and whether they saved today's check-in. Names and a yes or no, no values. */
  listCheckedInToday(): Promise<CheckedInMember[]>
  /** Saves today's daily check-in. The database also posts it to the feed. */
  saveDailyCheckin(input: NewDailyCheckin): Promise<DailyCheckin>
  /** Saves the baseline or this week's body check-in. */
  saveBodyCheckin(input: NewBodyCheckin): Promise<BodyCheckin>
}
