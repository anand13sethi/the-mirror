import { createContext, useContext } from 'react'
import { ghostService, type GhostService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const GhostServiceContext = createContext<GhostService>(ghostService)

export function useGhostService(): GhostService {
  return useContext(GhostServiceContext)
}
