import { isSupabaseConfigured } from '@/config/env'
import type { ProgressService } from './progress-service'
import { supabaseProgressService } from './supabase-progress-service'
import { unconfiguredProgressService } from './unconfigured-progress-service'

export type { ProgressService } from './progress-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const progressService: ProgressService = isSupabaseConfigured
  ? supabaseProgressService
  : unconfiguredProgressService
