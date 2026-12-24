import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import type { Query } from '@tanstack/react-query'
import type { PersistQueryClientProviderProps } from '@tanstack/react-query-persist-client'
import type { QueryClient } from '@tanstack/react-query'
import { clearSignedUrls } from '../signed-url-cache'

/**
 * The query cache can be kept on the device between visits, so Home and Progress show what the
 * person saw last time at once while the newest answer loads. It is deliberately small:
 *
 * - Stored: who may see the group (access), the first page of the feed's posts, this week's own daily
 *   check-ins and workout posts, and the latest published weekly report. Each is what the person may
 *   already see on their own screen. A filtered or searched feed, a single post, and the pages after
 *   the first are not stored: the first screen is all a restart needs.
 * - Never stored: body check-ins and their trends, the check-in history, notifications, ratings and
 *   their raters, comments, the circle (membership), profiles and push subscriptions.
 *
 * Everything stored is keyed by user id and cleared on sign-out (`clearPersistedCache`). Anything
 * older than `PERSIST_MAX_AGE_MS` is thrown away on load. Bump `PERSIST_BUSTER` when a stored shape
 * changes, so an old copy is never read in a new shape.
 *
 * The photo links inside the stored feed are signed and stop working within the hour. They are kept
 * so the photos show at once; a photo that fails is signed again (see the feed).
 *
 * A query is removed from memory when nothing has read it for `gcTime`. The persisted queries set
 * `gcTime` to `PERSIST_MAX_AGE_MS` so they are still there to be written, and to be restored, after
 * a visit to another page. Other queries keep the short default.
 */

export const PERSIST_STORAGE_KEY = 'the-mirror-query-cache'
export const PERSIST_BUSTER = 'v2'
export const PERSIST_MAX_AGE_MS = 24 * 60 * 60_000

/** Keeps the first page of an infinite query (the feed) and leaves every other answer as it is. */
function firstPageOnly(data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data
  const { pages, pageParams } = data as { pages?: unknown; pageParams?: unknown }
  if (!Array.isArray(pages) || !Array.isArray(pageParams)) return data
  return { pages: pages.slice(0, 1), pageParams: pageParams.slice(0, 1) }
}

/** Whether a query may be written to the device. Keys follow each feature's `*Keys` factory. */
export function shouldPersistQuery(query: Pick<Query, 'queryKey'>): boolean {
  const [head, , part] = query.queryKey
  switch (head) {
    case 'access': // ['access', 'me', userId]
      return query.queryKey[1] === 'me'
    case 'feed': // ['feed', userId, 'posts']
      return part === 'posts'
    case 'checkins': // ['checkins', userId, 'daily' | 'workout-days', weekStart]
      return part === 'daily' || part === 'workout-days'
    case 'weekly-report': // ['weekly-report', userId, 'latest']
      return part === 'latest'
    default:
      return false
  }
}

/**
 * The browser's local storage, or null when it cannot be used (some private modes and blocked
 * storage throw on access). Without it the app simply runs with no persisted cache.
 */
export function persistenceStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** The options `PersistQueryClientProvider` needs, for the given storage. */
export function persistOptions(
  storage: Storage,
): PersistQueryClientProviderProps['persistOptions'] {
  return {
    persister: createSyncStoragePersister({ storage, key: PERSIST_STORAGE_KEY }),
    maxAge: PERSIST_MAX_AGE_MS,
    buster: PERSIST_BUSTER,
    dehydrateOptions: {
      serializeData: firstPageOnly,
      shouldDehydrateQuery: (query) =>
        query.state.status === 'success' && shouldPersistQuery(query),
      // A reaction made offline is not saved: it cannot be sent again after a reload. (The feed also
      // refuses to send one while offline, so there is nothing to lose.)
      shouldDehydrateMutation: () => false,
    },
  }
}

/** Removes the stored copy. Called on sign-out and when a different person signs in. */
export function clearPersistedCache(): void {
  persistenceStorage()?.removeItem(PERSIST_STORAGE_KEY)
}

/**
 * Forgets the group's data everywhere on this device, except the access answer: the memory, the
 * stored copy and the photo links. Used when the database says the person may no longer enter.
 */
export function forgetGroupData(queryClient: QueryClient): void {
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'access' })
  clearPersistedCache()
  clearSignedUrls()
}
