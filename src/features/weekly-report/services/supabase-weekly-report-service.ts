import { z } from 'zod'
import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { LatestReport, OwnReportLine, ReportMember } from '../types'
import type { ReportHistoryService } from './report-history-service'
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

type StoredReport = { week_start: string; published_at: string; payload: unknown }

/** One stored snapshot as the app's report. A snapshot of an unknown shape is refused, safely. */
function toReport(data: StoredReport): LatestReport {
  const parsed = payloadSchema.safeParse(data.payload)
  if (!parsed.success) throw new AppError('unknown', { cause: parsed.error })
  return {
    weekStart: data.week_start,
    publishedAt: data.published_at,
    members: parsed.data.map(toMember),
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
      return toReport(data)
    } catch (error) {
      throw toAppError(error)
    }
  },
}

/**
 * The caller's own line from each published report, through a function that returns only that
 * line. The other members' numbers are never sent to the browser.
 */
export const supabaseReportHistoryService: ReportHistoryService = {
  async listOwnWeeks(limit): Promise<OwnReportLine[]> {
    try {
      const { data, error } = await getSupabase().rpc('own_report_weeks', { p_limit: limit })
      if (error) throw error
      return (data ?? []).map((row) => ({
        weekStart: row.week_start,
        sleepDays: row.sleep_days,
        workoutDays: row.workout_days,
        stepsDays: row.steps_days,
        targetsHit: row.targets_hit,
        streak: row.streak,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },
}
