import { AppError, toAppError, type ErrorLike } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import { addDays, istDay, istDayStart } from '../ist'
import type { BodyCheckin, DailyCheckin } from '../types'
import type { CheckinService } from './checkin-service'

// Neutral copy for the two expected refusals. The raw server text is kept in `cause` only.
const DAILY_ALREADY_SAVED = "You've already saved today's check-in."
const DAILY_NOT_TODAY = 'Check-ins can only be saved for today. Reload the page and try again.'
const DAILY_CLOSED = "Today's check-in closed at 11:55 PM."
// The database refuses a check-in after 23:55 IST with this SQLSTATE (20261226130000_checkin_cutoff.sql).
const CHECKIN_CLOSED_CODE = 'MR001'
const BODY_WEEK_ALREADY_SAVED = "This week's body check-in is already saved."
const BODY_JOIN_ALREADY_SAVED = 'Your baseline is already saved.'
const BODY_NOT_THIS_WEEK = 'Body check-ins can only be saved for this week. Reload and try again.'

/**
 * The cut-off refusal (`MR001`), unique violations (23505) and row level security refusals (42501)
 * get specific copy; anything else goes through the shared mapping, which never shows server text.
 */
function saveError(error: unknown, duplicate: string, refused: string): AppError {
  const code = (error as ErrorLike | null)?.code
  if (code === CHECKIN_CLOSED_CODE)
    return new AppError('validation', { message: DAILY_CLOSED, cause: error })
  if (code === '23505') return new AppError('validation', { message: duplicate, cause: error })
  if (code === '42501') return new AppError('forbidden', { message: refused, cause: error })
  return toAppError(error)
}

function toDaily(row: {
  id: string
  day: string
  sleep_hours: number | null
  workout: boolean | null
  steps_k: number | null
}): DailyCheckin {
  return {
    id: row.id,
    day: row.day,
    sleepHours: row.sleep_hours,
    workout: row.workout,
    stepsK: row.steps_k,
  }
}

function toBody(row: {
  id: string
  week_start: string
  is_join: boolean
  weight_kg: number | null
  waist_cm: number | null
  body_fat_pct: number | null
}): BodyCheckin {
  return {
    id: row.id,
    weekStart: row.week_start,
    isJoin: row.is_join,
    weightKg: row.weight_kg,
    waistCm: row.waist_cm,
    bodyFatPct: row.body_fat_pct,
  }
}

/**
 * Every read is filtered to the caller's own rows (`user_id` or `author_id`), even though row level
 * security would let members read the whole group. Writes name the caller's id, which the policy
 * checks against the session.
 */
export const supabaseCheckinService: CheckinService = {
  async listDailyCheckins(userId, from, to) {
    try {
      const { data, error } = await getSupabase()
        .from('daily_checkins')
        .select('id, day, sleep_hours, workout, steps_k')
        .eq('user_id', userId)
        .gte('day', from)
        .lte('day', to)
        .order('day')
      if (error) throw error
      return (data ?? []).map(toDaily)
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listWorkoutPostDays(userId, from, to) {
    try {
      // Workout updates by the caller whose IST day falls in [from, to].
      const { data, error } = await getSupabase()
        .from('posts')
        .select('created_at')
        .eq('author_id', userId)
        .eq('kind', 'update')
        .eq('update_category', 'workout')
        .gte('created_at', istDayStart(from))
        .lt('created_at', istDayStart(addDays(to, 1)))
      if (error) throw error
      return (data ?? []).map((row) => istDay(new Date(row.created_at)))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listBodyCheckins(userId) {
    try {
      const { data, error } = await getSupabase()
        .from('body_checkins')
        .select('id, week_start, is_join, weight_kg, waist_cm, body_fat_pct')
        .eq('user_id', userId)
        .order('week_start', { ascending: false })
      if (error) throw error
      return (data ?? []).map(toBody)
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listCheckedInToday() {
    try {
      const { data, error } = await getSupabase().rpc('checked_in_today')
      if (error) throw error
      return (data ?? []).map((row) => ({
        userId: row.user_id,
        displayName: row.display_name,
        checkedIn: row.checked_in,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async saveDailyCheckin(input) {
    try {
      const { data, error } = await getSupabase()
        .from('daily_checkins')
        .insert({
          user_id: input.userId,
          day: input.day,
          sleep_hours: input.sleepHours,
          workout: input.workout,
          steps_k: input.stepsK,
        })
        .select('id, day, sleep_hours, workout, steps_k')
        .single()
      if (error) throw error
      return toDaily(data)
    } catch (error) {
      throw saveError(error, DAILY_ALREADY_SAVED, DAILY_NOT_TODAY)
    }
  },

  async saveBodyCheckin(input) {
    try {
      const { data, error } = await getSupabase()
        .from('body_checkins')
        .insert({
          user_id: input.userId,
          week_start: input.weekStart,
          is_join: input.isJoin,
          weight_kg: input.weightKg,
          waist_cm: input.waistCm,
          body_fat_pct: input.bodyFatPct,
        })
        .select('id, week_start, is_join, weight_kg, waist_cm, body_fat_pct')
        .single()
      if (error) throw error
      return toBody(data)
    } catch (error) {
      throw saveError(
        error,
        input.isJoin ? BODY_JOIN_ALREADY_SAVED : BODY_WEEK_ALREADY_SAVED,
        BODY_NOT_THIS_WEEK,
      )
    }
  },
}
