import { useMemo } from 'react'
import { useAuth } from '@/features/auth'
import { ownPastWeeks, type PastWeek } from '../components/past-weeks'
import { useReportHistory } from './use-weekly-report'

/**
 * The signed-in member's own line from each published week, newest first. Other members' numbers
 * are read by the database but never leave `ownPastWeeks`. The Progress history uses this to sit
 * the published targets and streak beside each week's check-in status.
 */
export function useOwnPastWeeks(enabled = true) {
  const { user } = useAuth()
  const history = useReportHistory(enabled)
  const userId = user?.id ?? null
  const reports = history.data
  const weeks = useMemo<PastWeek[]>(
    () => (userId === null || reports === undefined ? [] : ownPastWeeks(reports, userId)),
    [reports, userId],
  )
  return {
    weeks,
    isPending: history.isPending,
    isError: history.isError,
    error: history.error,
    refetch: history.refetch,
  }
}
