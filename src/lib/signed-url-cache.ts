/**
 * Signed links for private files, reused until shortly before they expire. A new link makes the
 * browser download the file again, so reusing one keeps photos from reloading on every refetch.
 * Entries are keyed by user and path, so one person's links never serve another.
 *
 * The links are also kept on the device (localStorage, one key) with their expiry, so a photo is not
 * downloaded again when the app is opened again within the hour. A link is a bearer URL that lasts
 * an hour, which is why it is kept only that long: expired entries are dropped quietly when the copy
 * is read and whenever it is written. `clearSignedUrls` removes the copy and is called on sign-out.
 */

type CachedUrl = { url: string; expiresAt: number }

/** A cached link is not reused in its last ten minutes, so no image is handed out about to expire. */
export const SIGNED_URL_REFRESH_MARGIN_MS = 10 * 60_000

/** The one localStorage key that holds the links. Bump the suffix if the stored shape changes. */
export const SIGNED_URL_STORAGE_KEY = 'the-mirror-photo-links-v1'

const cache = new Map<string, CachedUrl>()
let restored = false
let savePending = false

function keyOf(userId: string, path: string): string {
  return `${userId}\n${path}`
}

/** The browser's storage, or null where it cannot be used (some private modes throw on access). */
function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function isCachedUrl(value: unknown): value is CachedUrl {
  if (typeof value !== 'object' || value === null) return false
  const { url, expiresAt } = value as Partial<CachedUrl>
  return typeof url === 'string' && typeof expiresAt === 'number' && Number.isFinite(expiresAt)
}

/**
 * Reads the links kept on the device into memory, dropping any that have expired. Done once, the
 * first time a link is asked for; a copy that cannot be read is ignored. Called again by tests to
 * stand in for a restart.
 */
export function restoreSignedUrls(now = Date.now()): void {
  restored = true
  cache.clear()
  try {
    const raw = storage()?.getItem(SIGNED_URL_STORAGE_KEY)
    if (!raw) return
    const stored: unknown = JSON.parse(raw)
    if (typeof stored !== 'object' || stored === null) return
    for (const [key, value] of Object.entries(stored)) {
      if (isCachedUrl(value) && value.expiresAt > now) cache.set(key, value)
    }
  } catch {
    // An unreadable copy is the same as no copy: the links are signed again.
  }
}

function write(): void {
  savePending = false
  const now = Date.now()
  const live: Record<string, CachedUrl> = {}
  for (const [key, value] of cache) {
    if (value.expiresAt > now) live[key] = value
  }
  try {
    const kept = storage()
    if (!kept) return
    if (Object.keys(live).length === 0) kept.removeItem(SIGNED_URL_STORAGE_KEY)
    else kept.setItem(SIGNED_URL_STORAGE_KEY, JSON.stringify(live))
  } catch {
    // Storage full or blocked: the links still work from memory this session.
  }
}

/** One write per burst: a page of photos remembers its links one by one. */
function scheduleWrite(): void {
  if (savePending) return
  savePending = true
  queueMicrotask(write)
}

function ensureRestored(): void {
  if (!restored) restoreSignedUrls()
}

/** A link that is still good for longer than the refresh margin, or null. */
export function freshSignedUrl(userId: string, path: string, now = Date.now()): string | null {
  ensureRestored()
  const cached = cache.get(keyOf(userId, path))
  return cached && cached.expiresAt - SIGNED_URL_REFRESH_MARGIN_MS > now ? cached.url : null
}

export function rememberSignedUrl(
  userId: string,
  path: string,
  url: string,
  expiresAt: number,
): void {
  ensureRestored()
  cache.set(keyOf(userId, path), { url, expiresAt })
  scheduleWrite()
}

/** Forgets the link for one photo, so the next read signs it again (used when the link fails). */
export function forgetSignedUrl(userId: string, path: string): void {
  ensureRestored()
  cache.delete(keyOf(userId, path))
  scheduleWrite()
}

/** Forgets every cached link, in memory and on the device. */
export function clearSignedUrls(): void {
  restored = true
  cache.clear()
  try {
    storage()?.removeItem(SIGNED_URL_STORAGE_KEY)
  } catch {
    // Nothing was stored that could be removed.
  }
}
