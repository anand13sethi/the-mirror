import { createContext, useContext } from 'react'
import { checkinService, type CheckinService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const CheckinServiceContext = createContext<CheckinService>(checkinService)

export function useCheckinService(): CheckinService {
  return useContext(CheckinServiceContext)
}
