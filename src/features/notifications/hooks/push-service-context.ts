import { createContext, useContext } from 'react'
import { pushService, type PushService } from '../services'

/** Lets tests swap the phone notification service. Without a provider, the real one is used. */
export const PushServiceContext = createContext<PushService>(pushService)

export function usePushService(): PushService {
  return useContext(PushServiceContext)
}
