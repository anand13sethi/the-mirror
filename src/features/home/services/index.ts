import { isSupabaseConfigured } from '@/config/env'
import type { HomeService } from './home-service'
import { supabaseHomeService } from './supabase-home-service'
import { unconfiguredHomeService } from './unconfigured-home-service'

export type { HomeService } from './home-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const homeService: HomeService = isSupabaseConfigured
  ? supabaseHomeService
  : unconfiguredHomeService
