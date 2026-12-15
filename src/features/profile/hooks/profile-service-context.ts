import { createContext, useContext } from 'react'
import { profileService, type ProfileService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const ProfileServiceContext = createContext<ProfileService>(profileService)

export function useProfileService(): ProfileService {
  return useContext(ProfileServiceContext)
}
