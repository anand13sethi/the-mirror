import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { LatestReport, LiveMember, OwnReportLine, ReportMember } from '../types'
import type { ReportHistoryService } from './report-history-service'
import type { WeeklyReportService } from './weekly-report-service'

const isCount = (value: unknown, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max

/**
 * One stored member line, or null when it is not the shape the database writes. Only the listed
 * keys are copied, so nothing else from the snapshot (an email, if one ever got in) can reach the UI.
 */
function toMember(line: unknown): ReportMember | null {
  if (typeof line !== 'object' || line === null) return null
  const row = line as Record<string, unknown>
  const score = row.score
  if (
    typeof row.user_id !== 'string' ||
    typeof row.display_name !== 'string' ||
    !isCount(row.sleep_days, 7) ||
    !isCount(row.workout_days, 7) ||
    !isCount(row.steps_days, 7) ||
    !isCount(row.targets_hit, 3) ||
    typeof score !== 'number' ||
    !(score >= 0 && score <= 100) ||
    !isCount(row.streak, 104)
  ) {
    return null
  }
  return {
    userId: row.user_id,
    displayName: row.display_name,
    sleepDays: row.sleep_days,
    workoutDays: row.workout_days,
    stepsDays: row.steps_days,
    targetsHit: row.targets_hit,
    score,
    streak: row.streak,
  }
}

type StoredReport = { week_start: string; published_at: string; payload: unknown }

/** One stored snapshot as the app's report. A snapshot of an unknown shape is refused, safely. */
function toReport(data: StoredReport): LatestReport {
  const lines = Array.isArray(data.payload) ? (data.payload as unknown[]).map(toMember) : null
  const members = lines?.filter((member) => member !== null)
  if (!members || members.length !== lines?.length) {
    throw new AppError('unknown', { cause: new Error('Unrecognised weekly report payload') })
  }
  return { weekStart: data.week_start, publishedAt: data.published_at, members }
}

/**
 * Every read goes through a table or function that row level security (or the function itself)
 * limits to members and the Ghost. The reports are stored snapshots; the live standings are counted
 * by the database on each read. No call returns an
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

  async liveStandings(): Promise<LiveMember[]> {
    try {
      const { data, error } = await getSupabase().rpc('weekly_live_standings')
      if (error) throw error
      return (data ?? []).map((row) => ({
        userId: row.user_id,
        displayName: row.display_name,
        sleepDays: row.sleep_days,
        workoutDays: row.workout_days,
        stepsDays: row.steps_days,
        targetsHit: row.targets_hit,
        score: row.score,
      }))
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
