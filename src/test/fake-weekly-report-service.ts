import { vi } from 'vitest'
import type { BodyChange, LatestReport, WeeklyReportService } from '@/features/weekly-report'

type Data = {
  /** The latest published report, or null when none is published yet. */
  report?: LatestReport | null
  body?: BodyChange[]
}

/**
 * A controllable WeeklyReportService for tests: it answers with `data`, and every call is a spy.
 * A test can replace one answer with `mockRejectedValueOnce` to check the error copy.
 */
export function fakeWeeklyReportService({ report = null, body = [] }: Data = {}) {
  return {
    latestReport: vi.fn<WeeklyReportService['latestReport']>(() => Promise.resolve(report)),
    bodyChanges: vi.fn<WeeklyReportService['bodyChanges']>(() => Promise.resolve(body)),
  }
}
