import { useMemo } from 'react'
import { pastWeeksFrom, type PastWeek } from '../components/past-weeks'
import { useReportHistory } from './use-weekly-report'

/**
 * The signed-in member's own line from each published week, newest first. The database returns
 * only that line, so no other member's numbers reach the browser. Progress uses it to sit the
 * published targets and streak beside each week's check-ins.
 */
export function useOwnPastWeeks(enabled = true) {
  const history = useReportHistory(enabled)
  const lines = history.data
  const weeks = useMemo<PastWeek[]>(
    () => (lines === undefined ? [] : pastWeeksFrom(lines)),
    [lines],
  )
  return {
    weeks,
    isPending: history.isPending,
    isError: history.isError,
    error: history.error,
    refetch: history.refetch,
  }
}
