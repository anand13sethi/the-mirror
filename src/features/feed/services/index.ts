import { isSupabaseConfigured } from '@/config/env'
import type { FeedService } from './feed-service'
import { supabaseFeedService } from './supabase-feed-service'
import { unconfiguredFeedService } from './unconfigured-feed-service'

export type { FeedService } from './feed-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const feedService: FeedService = isSupabaseConfigured
  ? supabaseFeedService
  : unconfiguredFeedService
