import { isSupabaseConfigured } from '@/config/env'
import type { CheckinService } from './checkin-service'
import { supabaseCheckinService } from './supabase-checkin-service'
import { unconfiguredCheckinService } from './unconfigured-checkin-service'

export type { CheckinService } from './checkin-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const checkinService: CheckinService = isSupabaseConfigured
  ? supabaseCheckinService
  : unconfiguredCheckinService
