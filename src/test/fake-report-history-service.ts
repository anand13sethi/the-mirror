import { vi } from 'vitest'
import type { LatestReport, ReportHistoryService } from '@/features/weekly-report'

type Data = {
  /** The published reports, newest week first. Each one holds every member's line. */
  reports?: LatestReport[]
}

/**
 * A controllable ReportHistoryService for tests: it answers with `reports`, and every call is a spy.
 * A test can replace the answer with `mockRejectedValueOnce` to check the error copy.
 */
export function fakeReportHistoryService({ reports = [] }: Data = {}) {
  return {
    listReports: vi.fn<ReportHistoryService['listReports']>(() => Promise.resolve([...reports])),
  }
}
