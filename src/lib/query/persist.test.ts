import { dehydrate, QueryClient, type Query } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { freshSignedUrl, rememberSignedUrl, clearSignedUrls } from '../signed-url-cache'
import {
  clearPersistedCache,
  forgetGroupData,
  PERSIST_STORAGE_KEY,
  persistenceStorage,
  persistOptions,
  shouldPersistQuery,
} from './persist'

/** Only the key and the state matter to the rule, so a query is faked with those. */
function queryWith(queryKey: readonly unknown[], status: 'success' | 'pending' = 'success') {
  return { queryKey, state: { status } } as unknown as Query
}

describe('shouldPersistQuery', () => {
  it('keeps what Home and Progress need to open at once, for the signed-in person', () => {
    expect(shouldPersistQuery(queryWith(['access', 'me', 'user-1']))).toBe(true)
    expect(shouldPersistQuery(queryWith(['feed', 'user-1', 'posts']))).toBe(true)
    expect(shouldPersistQuery(queryWith(['checkins', 'user-1', 'daily', '2026-12-14']))).toBe(true)
    expect(
      shouldPersistQuery(queryWith(['checkins', 'user-1', 'workout-days', '2026-12-14'])),
    ).toBe(true)
    expect(shouldPersistQuery(queryWith(['weekly-report', 'user-1', 'latest']))).toBe(true)
  })

  it('never keeps body metrics, the check-in history, notifications, ratings, comments or the circle', () => {
    for (const key of [
      ['checkins', 'user-1', 'body'],
      ['checkins', 'user-1', 'history', '2025-12-16', '2026-12-16'],
      ['notifications', 'user-1', 'list'],
      ['notifications', 'user-1', 'unread'],
      ['ratings', 'user-1', 'summary', 'post-1'],
      ['ratings', 'user-1', 'batch', 'post-1'],
      ['feed', 'user-1', 'comments', 'post-1'],
      ['membership', 'user-1', 'members'],
      ['membership', 'user-1', 'proposals'],
      ['profile', 'user-1'],
      ['weekly-report', 'user-1', 'history'],
      ['ghost', 'user-1'],
    ]) {
      expect(shouldPersistQuery(queryWith(key)), JSON.stringify(key)).toBe(false)
    }
  })

  it('only writes queries that have an answer, never one still loading or failed', () => {
    const options = persistOptions(window.localStorage)
    const shouldDehydrate = options?.dehydrateOptions?.shouldDehydrateQuery
    expect(shouldDehydrate?.(queryWith(['feed', 'user-1', 'posts'], 'success'))).toBe(true)
    expect(shouldDehydrate?.(queryWith(['feed', 'user-1', 'posts'], 'pending'))).toBe(false)
  })
})

describe('the stored copy', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it('is removed by clearPersistedCache, under its own key', () => {
    window.localStorage.setItem(PERSIST_STORAGE_KEY, '{"clientState":{}}')
    window.localStorage.setItem('unrelated', 'keep me')
    clearPersistedCache()
    expect(window.localStorage.getItem(PERSIST_STORAGE_KEY)).toBeNull()
    expect(window.localStorage.getItem('unrelated')).toBe('keep me')
  })

  it('has no storage to use when the browser blocks it, and the app runs without a cache', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    expect(persistenceStorage()).toBeNull()
    expect(() => clearPersistedCache()).not.toThrow()
  })

  it('keeps the newest data for at most a day, and tags it with a build buster', () => {
    const options = persistOptions(window.localStorage)
    expect(options?.maxAge).toBe(24 * 60 * 60_000)
    expect(options?.buster).toBe('v2')
  })

  it('saves only the allowed queries when a full client is saved', () => {
    const kept = [
      ['access', 'me', 'user-1'],
      ['feed', 'user-1', 'posts'],
      ['checkins', 'user-1', 'daily', '2026-12-14'],
      ['checkins', 'user-1', 'workout-days', '2026-12-14'],
      ['weekly-report', 'user-1', 'latest'],
    ]
    const dropped = [
      ['checkins', 'user-1', 'body'],
      ['checkins', 'user-1', 'history', '2025-12-16', '2026-12-16'],
      ['notifications', 'user-1', 'list'],
      ['feed', 'user-1', 'comments', 'post-1'],
      ['ratings', 'user-1', 'summary', 'post-1'],
      ['membership', 'user-1', 'members'],
      ['profile', 'user-1'],
    ]
    const client = new QueryClient()
    for (const key of [...kept, ...dropped]) client.setQueryData(key, { value: 1 })

    const saved = dehydrate(client, persistOptions(window.localStorage)?.dehydrateOptions)
    const savedKeys = saved.queries.map((query) => JSON.stringify(query.queryKey)).sort()
    expect(savedKeys).toEqual(kept.map((key) => JSON.stringify(key)).sort())
  })
})

describe('the feed on the device', () => {
  it('keeps only the first page of the feed, with the cursor it was read with', () => {
    const client = new QueryClient()
    client.setQueryData(['feed', 'user-1', 'posts'], {
      pages: [{ posts: ['a'] }, { posts: ['b'] }, { posts: ['c'] }],
      pageParams: [null, { id: 'a' }, { id: 'b' }],
    })
    client.setQueryData(['access', 'me', 'user-1'], { isMember: true })

    const saved = dehydrate(client, persistOptions(window.localStorage)?.dehydrateOptions)
    const feed = saved.queries.find((query) => query.queryKey[0] === 'feed')
    expect(feed?.state.data).toEqual({ pages: [{ posts: ['a'] }], pageParams: [null] })
    // Every other answer is written whole.
    const access = saved.queries.find((query) => query.queryKey[0] === 'access')
    expect(access?.state.data).toEqual({ isMember: true })
  })

  it('does not keep a filtered or searched feed, or one post', () => {
    for (const key of [
      ['feed', 'user-1', 'filtered', 'q=run'],
      ['feed', 'user-1', 'post', 'post-1'],
    ]) {
      expect(shouldPersistQuery(queryWith(key)), JSON.stringify(key)).toBe(false)
    }
  })
})

describe('forgetGroupData', () => {
  afterEach(() => {
    window.localStorage.clear()
    clearSignedUrls()
  })

  it('forgets the group on this device but keeps the access answer', () => {
    const client = new QueryClient()
    client.setQueryData(['access', 'me', 'user-1'], { isMember: true })
    client.setQueryData(['feed', 'user-1', 'posts'], { pages: [], pageParams: [] })
    window.localStorage.setItem(PERSIST_STORAGE_KEY, '{"clientState":{}}')
    rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', Date.now() + 3_600_000)

    forgetGroupData(client)

    expect(client.getQueryData(['feed', 'user-1', 'posts'])).toBeUndefined()
    expect(client.getQueryData(['access', 'me', 'user-1'])).toEqual({ isMember: true })
    expect(window.localStorage.getItem(PERSIST_STORAGE_KEY)).toBeNull()
    expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBeNull()
  })
})
