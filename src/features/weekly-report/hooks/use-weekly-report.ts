import { useQuery, useQueryClient } from '@tanstack/react-query'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { istWeekStart, useIstToday } from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { PAST_WEEKS_LIMIT } from '../components/past-weeks'
import { reportStaleTime } from '../freshness'
import type { LatestReport } from '../types'
import { useReportHistoryService } from './report-history-service-context'
import { useWeeklyReportService } from './weekly-report-service-context'
import { PERSIST_MAX_AGE_MS } from '@/lib/query/persist'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const weeklyReportKeys = {
  all: (userId: string | null) => ['weekly-report', userId] as const,
  latest: (userId: string | null) => [...weeklyReportKeys.all(userId), 'latest'] as const,
  history: (userId: string | null) => [...weeklyReportKeys.all(userId), 'history'] as const,
  liveAll: (userId: string | null) => [...weeklyReportKeys.all(userId), 'live'] as const,
  live: (userId: string | null, weekStart: string) =>
    [...weeklyReportKeys.liveAll(userId), weekStart] as const,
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
    staleTime: (query) => reportStaleTime(query.state.data?.[0], query.state.dataUpdatedAt),
    enabled: enabled && userId !== null,
  })
}

/** Whether the signed-in person may read the group's numbers: a member or the Ghost. */
function useReportAccess() {
  const { user, status, isConfigured } = useAuth()
  const access = useAccess()
  const userId = user?.id ?? null
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  return { access, isConfigured, role, allowed: allowed && userId !== null, userId }
}

/**
 * Every member's counts for the week so far, counted by the database with the report's own rules
 * (sleep, workout and steps only; no body data). The key carries the IST week, so Monday starts
 * a fresh one. It stays on the short default freshness: a saved check-in changes it.
 */
export function useLiveStandings() {
  const service = useWeeklyReportService()
  const { allowed, userId } = useReportAccess()
  const weekStart = istWeekStart(useIstToday())
  return useQuery({
    queryKey: weeklyReportKeys.live(userId, weekStart),
    queryFn: () => service.liveStandings(),
    enabled: allowed,
  })
}

/** Returns a function that marks the live standings stale, for after a check-in is saved. */
export function useRefreshLiveStandings() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return () => void queryClient.invalidateQueries({ queryKey: weeklyReportKeys.liveAll(userId) })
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
  const service = useWeeklyReportService()
  const { access, isConfigured, role, allowed, userId } = useReportAccess()

  const latest = useQuery({
    queryKey: weeklyReportKeys.latest(userId),
    gcTime: PERSIST_MAX_AGE_MS,
    queryFn: () => service.latestReport(),
    staleTime: (query) => reportStaleTime(query.state.data, query.state.dataUpdatedAt),
    enabled: allowed,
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
