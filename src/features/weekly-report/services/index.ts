import { isSupabaseConfigured } from '@/config/env'
import {
  supabaseReportHistoryService,
  supabaseWeeklyReportService,
} from './supabase-weekly-report-service'
import {
  unconfiguredReportHistoryService,
  unconfiguredWeeklyReportService,
} from './unconfigured-weekly-report-service'
import type { ReportHistoryService } from './report-history-service'
import type { WeeklyReportService } from './weekly-report-service'

export type { ReportHistoryService } from './report-history-service'
export type { WeeklyReportService } from './weekly-report-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const weeklyReportService: WeeklyReportService = isSupabaseConfigured
  ? supabaseWeeklyReportService
  : unconfiguredWeeklyReportService

/** The published-report history the Past weeks card reads: real when configured, inert otherwise. */
export const reportHistoryService: ReportHistoryService = isSupabaseConfigured
  ? supabaseReportHistoryService
  : unconfiguredReportHistoryService
