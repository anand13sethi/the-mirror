// The logic of the cleanup-photos Edge Function, kept free of Deno and Supabase imports so the tests
// can run it. index.ts wires it to the real storage bucket and table.

/** The bucket that holds post photos. Must match the bucket in the core schema migration. */
export const PHOTO_BUCKET = 'post-photos'

/** The private bucket of progress photos (20261226142000_progress_photos.sql). */
export const PROGRESS_PHOTO_BUCKET = 'progress-photos'

/** Every bucket with queued removals. Must match the bucket check on photo_removals. */
export const PHOTO_BUCKETS = [PHOTO_BUCKET, PROGRESS_PHOTO_BUCKET] as const

/** How many queued photos one run handles. A daily run clears any backlog over a few days. */
export const BATCH_SIZE = 500

/**
 * How many paths go into one remove call and one delete call. Kept small so the requests stay well
 * under the URL length limit, and so progress is kept if a later group fails.
 */
export const CHUNK_SIZE = 100

/** What the cleanup needs from the outside world. index.ts implements it with the service role. */
export type CleanupStore = {
  /** Up to `limit` queued photo paths, oldest first. */
  queuedPaths(limit: number): Promise<string[]>
  /** Removes these files from the store's bucket. Missing files are not an error. */
  removeFiles(paths: string[]): Promise<void>
  /** Forgets these paths once their files are gone. */
  forgetQueued(paths: string[]): Promise<void>
}

export type CleanupResult = { removed: number; refused: number }

/**
 * The only path shape the app ever uploads: `<owner uuid>/<uuid>.<webp|jpg|png>`. Mirrors
 * public.is_photo_path in the database, for any owner, and keeps `..`, folders and other buckets'
 * layouts out of a Storage call made with the service role.
 */
const PHOTO_PATH =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$/

export function isValidPhotoPath(path: unknown): path is string {
  return typeof path === 'string' && !path.includes('..') && PHOTO_PATH.test(path)
}

/**
 * Removes one batch of queued photos, a group of CHUNK_SIZE at a time. The record of a path is
 * forgotten only after its file has been removed, so a failed group is simply tried again the next
 * day, and the groups before it stay done. An empty queue is a success.
 *
 * `removed` counts the paths handled, not the files deleted: Storage does not report a file that was
 * already gone, and that is not an error. A queued path that is not a valid photo path is never sent to
 * Storage: it is forgotten at once (retrying could never help) and counted in `refused`, not logged.
 */
export async function cleanupBatch(
  store: CleanupStore,
  limit = BATCH_SIZE,
): Promise<CleanupResult> {
  const queued = await store.queuedPaths(limit)
  const paths = queued.filter(isValidPhotoPath)
  const refusedPaths = queued.filter((path) => !isValidPhotoPath(path))
  for (let start = 0; start < refusedPaths.length; start += CHUNK_SIZE) {
    await store.forgetQueued(refusedPaths.slice(start, start + CHUNK_SIZE))
  }
  let removed = 0
  for (let start = 0; start < paths.length; start += CHUNK_SIZE) {
    const group = paths.slice(start, start + CHUNK_SIZE)
    await store.removeFiles(group)
    await store.forgetQueued(group)
    removed += group.length
  }
  return { removed, refused: refusedPaths.length }
}

/**
 * One batch for each bucket, through that bucket's own queue rows and store, so a path is only ever
 * removed from the bucket it was queued for. Every bucket gets the same path check.
 */
export async function cleanupBuckets(
  storeFor: (bucket: string) => CleanupStore,
  limit = BATCH_SIZE,
): Promise<CleanupResult> {
  let removed = 0
  let refused = 0
  for (const bucket of PHOTO_BUCKETS) {
    const result = await cleanupBatch(storeFor(bucket), limit)
    removed += result.removed
    refused += result.refused
  }
  return { removed, refused }
}

export { secretMatches } from '../_shared/secret.ts'
