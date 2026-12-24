// Edge Function: removes the photo files of deleted posts. Called once a day by the photo-cleanup
// GitHub Actions workflow, with the shared secret CLEANUP_SECRET in the x-cleanup-secret header. The
// function is deployed with --no-verify-jwt (the workflow has no user session), so the secret is what
// keeps strangers out. See docs/database.md, "Photo cleanup".
//
// Deno runtime: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'
import {
  BATCH_SIZE,
  PHOTO_BUCKET,
  cleanupBatch,
  secretMatches,
  type CleanupStore,
} from './cleanup.ts'

/** The private bucket of progress photos (20261226142000_progress_photos.sql). Each bucket has its own queue rows. */
const PROGRESS_PHOTO_BUCKET = 'progress-photos'

const JSON_HEADERS = { 'Content-Type': 'application/json' }

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!secretMatches(request.headers.get('x-cleanup-secret'), Deno.env.get('CLEANUP_SECRET'))) {
    return json({ error: 'unauthorized' }, 401)
  }

  try {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    )
    const posts = await cleanupBatch(storeFor(admin, PHOTO_BUCKET), BATCH_SIZE)
    const progress = await cleanupBatch(storeFor(admin, PROGRESS_PHOTO_BUCKET), BATCH_SIZE)
    return json({
      removed: posts.removed + progress.removed,
      refused: posts.refused + progress.refused,
    })
  } catch (error) {
    // The detail stays in the function logs; the caller gets a fixed message.
    console.error('cleanup-photos failed', error)
    return json({ error: 'cleanup_failed' }, 500)
  }
})

/** The queue rows of one bucket and the bucket itself, through the service-role client. Oldest queued first. */
function storeFor(admin: SupabaseClient, bucket: string): CleanupStore {
  return {
    async queuedPaths(limit) {
      const { data, error } = await admin
        .from('photo_removals')
        .select('path')
        .eq('bucket', bucket)
        .order('queued_at', { ascending: true })
        .limit(limit)
      if (error) throw error
      return (data ?? []).map((row) => row.path)
    },
    async removeFiles(paths) {
      const { error } = await admin.storage.from(bucket).remove(paths)
      if (error) throw error
    },
    async forgetQueued(paths) {
      const { error } = await admin
        .from('photo_removals')
        .delete()
        .eq('bucket', bucket)
        .in('path', paths)
      if (error) throw error
    },
  }
}
