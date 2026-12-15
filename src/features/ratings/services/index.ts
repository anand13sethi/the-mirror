import { isSupabaseConfigured } from '@/config/env'
import type { RatingsService } from './ratings-service'
import { supabaseRatingsService } from './supabase-ratings-service'
import { unconfiguredRatingsService } from './unconfigured-ratings-service'

export type { RatingsService } from './ratings-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const ratingsService: RatingsService = isSupabaseConfigured
  ? supabaseRatingsService
  : unconfiguredRatingsService
