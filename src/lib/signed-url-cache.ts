/**
 * Signed links for private files, reused until shortly before they expire. A new link makes the
 * browser download the file again, so reusing one keeps photos from reloading on every refetch.
 * Entries are keyed by user and path, so one person's links never serve another. `clearSignedUrls`
 * is called on sign-out.
 */

type CachedUrl = { url: string; expiresAt: number }

/** A cached link is not reused in its last ten minutes, so no image is handed out about to expire. */
export const SIGNED_URL_REFRESH_MARGIN_MS = 10 * 60_000

const cache = new Map<string, CachedUrl>()

function keyOf(userId: string, path: string): string {
  return `${userId}\n${path}`
}

/** A link that is still good for longer than the refresh margin, or null. */
export function freshSignedUrl(userId: string, path: string, now = Date.now()): string | null {
  const cached = cache.get(keyOf(userId, path))
  return cached && cached.expiresAt - SIGNED_URL_REFRESH_MARGIN_MS > now ? cached.url : null
}

export function rememberSignedUrl(
  userId: string,
  path: string,
  url: string,
  expiresAt: number,
): void {
  cache.set(keyOf(userId, path), { url, expiresAt })
}

/** Forgets the link for one photo, so the next read signs it again (used when the link fails). */
export function forgetSignedUrl(userId: string, path: string): void {
  cache.delete(keyOf(userId, path))
}

/** Forgets every cached link. */
export function clearSignedUrls(): void {
  cache.clear()
}
