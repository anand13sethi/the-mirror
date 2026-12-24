import { createContext, useContext } from 'react'
import { homeService, type HomeService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const HomeServiceContext = createContext<HomeService>(homeService)

export function useHomeService(): HomeService {
  return useContext(HomeServiceContext)
}
