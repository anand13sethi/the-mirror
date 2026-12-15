// The logic of the cleanup-photos Edge Function, kept free of Deno and Supabase imports so the tests
// can run it. index.ts wires it to the real storage bucket and table.

/** The bucket that holds post photos. Must match the bucket in the core schema migration. */
export const PHOTO_BUCKET = 'post-photos'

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
  /** Removes these files from the post photo bucket. Missing files are not an error. */
  removeFiles(paths: string[]): Promise<void>
  /** Forgets these paths once their files are gone. */
  forgetQueued(paths: string[]): Promise<void>
}

export type CleanupResult = { removed: number }

/**
 * Removes one batch of queued photos, a group of CHUNK_SIZE at a time. The record of a path is
 * forgotten only after its file has been removed, so a failed group is simply tried again the next
 * day, and the groups before it stay done. An empty queue is a success.
 *
 * `removed` counts the paths handled, not the files deleted: Storage does not report a file that was
 * already gone, and that is not an error.
 */
export async function cleanupBatch(
  store: CleanupStore,
  limit = BATCH_SIZE,
): Promise<CleanupResult> {
  const paths = await store.queuedPaths(limit)
  let removed = 0
  for (let start = 0; start < paths.length; start += CHUNK_SIZE) {
    const group = paths.slice(start, start + CHUNK_SIZE)
    await store.removeFiles(group)
    await store.forgetQueued(group)
    removed += group.length
  }
  return { removed }
}

/**
 * Compares the secret sent with a request against the expected one, in time that does not depend on
 * where they differ. A missing expected secret never matches, so an unset function refuses every call.
 */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!expected || given === null) return false
  let difference = given.length ^ expected.length
  const length = Math.max(given.length, expected.length)
  for (let i = 0; i < length; i += 1) {
    difference |= (given.charCodeAt(i) || 0) ^ (expected.charCodeAt(i) || 0)
  }
  return difference === 0
}
