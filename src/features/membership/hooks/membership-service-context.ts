import { createContext, useContext } from 'react'
import { membershipService, type MembershipService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const MembershipServiceContext = createContext<MembershipService>(membershipService)

export function useMembershipService(): MembershipService {
  return useContext(MembershipServiceContext)
}
