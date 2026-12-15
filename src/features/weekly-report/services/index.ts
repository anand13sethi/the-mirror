import { isSupabaseConfigured } from '@/config/env'
import { supabaseWeeklyReportService } from './supabase-weekly-report-service'
import { unconfiguredWeeklyReportService } from './unconfigured-weekly-report-service'
import type { WeeklyReportService } from './weekly-report-service'

export type { WeeklyReportService } from './weekly-report-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const weeklyReportService: WeeklyReportService = isSupabaseConfigured
  ? supabaseWeeklyReportService
  : unconfiguredWeeklyReportService
