import { isSupabaseConfigured } from '@/config/env'
import type { AccessService } from './access-service'
import { supabaseAccessService } from './supabase-access-service'
import { unconfiguredAccessService } from './unconfigured-access-service'

export type { AccessService } from './access-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const accessService: AccessService = isSupabaseConfigured
  ? supabaseAccessService
  : unconfiguredAccessService
