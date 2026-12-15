import { isSupabaseConfigured } from '@/config/env'
import type { ComposerService } from './composer-service'
import { supabaseComposerService } from './supabase-composer-service'
import { unconfiguredComposerService } from './unconfigured-composer-service'

export type { ComposerService } from './composer-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const composerService: ComposerService = isSupabaseConfigured
  ? supabaseComposerService
  : unconfiguredComposerService
