import { createContext, useContext } from 'react'
import { reportHistoryService, type ReportHistoryService } from '../services'

/** Lets tests swap the history service. Without a provider, the real service is used. */
export const ReportHistoryServiceContext = createContext<ReportHistoryService>(reportHistoryService)

export function useReportHistoryService(): ReportHistoryService {
  return useContext(ReportHistoryServiceContext)
}
