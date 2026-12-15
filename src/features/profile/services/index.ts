import { isSupabaseConfigured } from '@/config/env'
import type { ProfileService } from './profile-service'
import { supabaseProfileService } from './supabase-profile-service'
import { unconfiguredProfileService } from './unconfigured-profile-service'

export type { ProfileService } from './profile-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const profileService: ProfileService = isSupabaseConfigured
  ? supabaseProfileService
  : unconfiguredProfileService
