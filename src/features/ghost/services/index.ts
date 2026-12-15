import { isSupabaseConfigured } from '@/config/env'
import type { GhostService } from './ghost-service'
import { supabaseGhostService } from './supabase-ghost-service'
import { unconfiguredGhostService } from './unconfigured-ghost-service'

export type { GhostService } from './ghost-service'

/** The service the console uses: real when Supabase is configured, inert otherwise. */
export const ghostService: GhostService = isSupabaseConfigured
  ? supabaseGhostService
  : unconfiguredGhostService
