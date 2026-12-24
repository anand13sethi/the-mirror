import { vi } from 'vitest'
import type { LatestReport, LiveMember, WeeklyReportService } from '@/features/weekly-report'

type Data = {
  /** The latest published report, or null when none is published yet. */
  report?: LatestReport | null
  /** The week so far, for the live standings. */
  live?: LiveMember[]
}

/**
 * A controllable WeeklyReportService for tests: it answers with `data`, and every call is a spy.
 * A test can replace one answer with `mockRejectedValueOnce` to check the error copy.
 */
export function fakeWeeklyReportService({ report = null, live = [] }: Data = {}) {
  return {
    latestReport: vi.fn<WeeklyReportService['latestReport']>(() => Promise.resolve(report)),
    liveStandings: vi.fn<WeeklyReportService['liveStandings']>(() => Promise.resolve([...live])),
  }
}
