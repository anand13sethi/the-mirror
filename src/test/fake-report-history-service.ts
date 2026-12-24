import { vi } from 'vitest'
import type { OwnReportLine, ReportHistoryService } from '@/features/weekly-report'

type Data = {
  /** The caller's own line from each published week, newest week first. */
  weeks?: OwnReportLine[]
}

/**
 * A controllable ReportHistoryService for tests: it answers with `weeks`, and every call is a spy.
 * A test can replace the answer with `mockRejectedValueOnce` to check the error copy.
 */
export function fakeReportHistoryService({ weeks = [] }: Data = {}) {
  return {
    listOwnWeeks: vi.fn<ReportHistoryService['listOwnWeeks']>(() => Promise.resolve([...weeks])),
  }
}
