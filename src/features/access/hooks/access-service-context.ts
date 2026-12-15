import { createContext, useContext } from 'react'
import { accessService, type AccessService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const AccessServiceContext = createContext<AccessService>(accessService)

export function useAccessService(): AccessService {
  return useContext(AccessServiceContext)
}
