import { createContext, useContext } from 'react'
import { feedService, type FeedService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const FeedServiceContext = createContext<FeedService>(feedService)

export function useFeedService(): FeedService {
  return useContext(FeedServiceContext)
}
