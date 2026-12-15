import { useQuery } from '@tanstack/react-query'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { PAST_WEEKS_LIMIT } from '../components/past-weeks'
import type { LatestReport } from '../types'
import { useReportHistoryService } from './report-history-service-context'
import { useWeeklyReportService } from './weekly-report-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const weeklyReportKeys = {
  all: (userId: string | null) => ['weekly-report', userId] as const,
  latest: (userId: string | null) => [...weeklyReportKeys.all(userId), 'latest'] as const,
  body: (userId: string | null, weekStart: string) =>
    [...weeklyReportKeys.all(userId), 'body', weekStart] as const,
  history: (userId: string | null) => [...weeklyReportKeys.all(userId), 'history'] as const,
}

/**
 * The published reports, newest first, for the Past weeks card. Nothing is read unless the person
 * is signed in and `enabled` (the Progress screen passes it only for members).
 */
export function useReportHistory(enabled: boolean) {
  const { user } = useAuth()
  const service = useReportHistoryService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: weeklyReportKeys.history(userId),
    queryFn: () => service.listReports(PAST_WEEKS_LIMIT),
    enabled: enabled && userId !== null,
  })
}

/**
 * What the report cards show, decided in one place so both cards agree. Nothing is read unless the
 * person is signed in and is a member or the Ghost (the database checks this again).
 */
export type ReportView =
  | { status: 'unconfigured' }
  | { status: 'pending' }
  | { status: 'hidden' }
  | { status: 'failed'; message: string; retry: () => void }
  | { status: 'empty' }
  | { status: 'ready'; report: LatestReport }

export function useLatestReportView(): ReportView {
  const { user, status, isConfigured } = useAuth()
  const access = useAccess()
  const service = useWeeklyReportService()
  const userId = user?.id ?? null
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)

  const latest = useQuery({
    queryKey: weeklyReportKeys.latest(userId),
    queryFn: () => service.latestReport(),
    enabled: allowed && userId !== null,
  })

  // Without a backend there is nothing to ask: show the empty state and call nothing.
  if (!isConfigured) return { status: 'unconfigured' }
  if (!role) {
    if (access.isError) {
      return {
        status: 'failed',
        message: toAppError(access.error).message,
        retry: () => void access.refetch(),
      }
    }
    return { status: 'pending' }
  }
  if (!canEnter(role)) return { status: 'hidden' }
  if (latest.isError) {
    return {
      status: 'failed',
      message: toAppError(latest.error).message,
      retry: () => void latest.refetch(),
    }
  }
  if (latest.isPending) return { status: 'pending' }
  if (!latest.data) return { status: 'empty' }
  return { status: 'ready', report: latest.data }
}

/** Body changes for the report's week, read live. Runs only once a report is on screen. */
export function useBodyChanges(weekStart: string | null) {
  const { user } = useAuth()
  const service = useWeeklyReportService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: weeklyReportKeys.body(userId, weekStart ?? ''),
    queryFn: () => {
      if (weekStart === null) throw new Error('No report week to read.')
      return service.bodyChanges(weekStart)
    },
    enabled: weekStart !== null && userId !== null,
  })
}
