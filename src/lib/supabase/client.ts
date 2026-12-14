import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env } from '@/config/env'
import { AppError } from '@/lib/errors'
import type { Database } from '@/lib/supabase/database.types'

/**
 * The one Supabase client. LAYERING RULE: only feature services (`src/features/**\/services/**`)
 * and `src/lib/**` may import this module. Routes, components and `src/app` go through those
 * services (ESLint enforces it). The browser holds only the publishable key, so row level
 * security in the database is the only access boundary.
 */
export type AppSupabaseClient = SupabaseClient<Database>

function createAppClient(): AppSupabaseClient | null {
  // Never build a client from missing, invalid or secret configuration.
  if (!env.configured) return null
  return createClient<Database>(env.supabaseUrl, env.supabasePublishableKey, {
    auth: {
      persistSession: true, // default storage: localStorage
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  })
}

/** `null` when the environment is not configured. Use `getSupabase()` when it must exist. */
export const supabase: AppSupabaseClient | null = createAppClient()

/** The client, or an `unconfigured` AppError if the environment is not set up. */
export function getSupabase(): AppSupabaseClient {
  if (!supabase) throw new AppError('unconfigured')
  return supabase
}
