import { z } from 'zod'
import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { BodyChange, LatestReport, ReportMember } from '../types'
import type { WeeklyReportService } from './weekly-report-service'

// One stored member line. zod drops any key it does not list, so nothing else from the snapshot
// (an email, if one ever got in) can reach the UI.
const memberSchema = z.object({
  user_id: z.string(),
  display_name: z.string(),
  sleep_days: z.number().int().min(0).max(7),
  workout_days: z.number().int().min(0).max(7),
  steps_days: z.number().int().min(0).max(7),
  targets_hit: z.number().int().min(0).max(3),
  score: z.number().min(0).max(100),
  streak: z.number().int().min(0).max(104),
})
const payloadSchema = z.array(memberSchema)

function toMember(row: z.infer<typeof memberSchema>): ReportMember {
  return {
    userId: row.user_id,
    displayName: row.display_name,
    sleepDays: row.sleep_days,
    workoutDays: row.workout_days,
    stepsDays: row.steps_days,
    targetsHit: row.targets_hit,
    score: row.score,
    streak: row.streak,
  }
}

/**
 * Every read goes through a table or function that row level security limits to members and the
 * Ghost. The reports are stored snapshots; the body changes are read live. No call returns an
 * email, and the snapshot is only ever read, never written, from here.
 */
export const supabaseWeeklyReportService: WeeklyReportService = {
  async latestReport(): Promise<LatestReport | null> {
    try {
      const { data, error } = await getSupabase()
        .from('weekly_reports')
        .select('week_start, payload, published_at')
        .order('week_start', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      const parsed = payloadSchema.safeParse(data.payload)
      if (!parsed.success) throw new AppError('unknown', { cause: parsed.error })
      return {
        weekStart: data.week_start,
        publishedAt: data.published_at,
        members: parsed.data.map(toMember),
      }
    } catch (error) {
      throw toAppError(error)
    }
  },

  async bodyChanges(weekStart): Promise<BodyChange[]> {
    try {
      const { data, error } = await getSupabase().rpc('weekly_report_body', {
        p_week: weekStart,
      })
      if (error) throw error
      return (data ?? []).map((row) => ({
        userId: row.user_id,
        displayName: row.display_name,
        weightWeeklyKg: row.weight_change_kg,
        waistWeeklyCm: row.waist_change_cm,
        bodyFatWeeklyPct: row.body_fat_change_pct,
        weightOverallKg: row.weight_overall_change_kg,
        waistOverallCm: row.waist_overall_change_cm,
        bodyFatOverallPct: row.body_fat_overall_change_pct,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },
}
