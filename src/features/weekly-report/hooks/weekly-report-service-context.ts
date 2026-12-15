import { createContext, useContext } from 'react'
import { weeklyReportService, type WeeklyReportService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const WeeklyReportServiceContext = createContext<WeeklyReportService>(weeklyReportService)

export function useWeeklyReportService(): WeeklyReportService {
  return useContext(WeeklyReportServiceContext)
}
