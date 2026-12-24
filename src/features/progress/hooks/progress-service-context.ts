import { createContext, useContext } from 'react'
import { progressService, type ProgressService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const ProgressServiceContext = createContext<ProgressService>(progressService)

export function useProgressService(): ProgressService {
  return useContext(ProgressServiceContext)
}
