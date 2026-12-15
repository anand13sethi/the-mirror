import { createContext, useContext } from 'react'
import { ratingsService, type RatingsService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const RatingsServiceContext = createContext<RatingsService>(ratingsService)

export function useRatingsService(): RatingsService {
  return useContext(RatingsServiceContext)
}
