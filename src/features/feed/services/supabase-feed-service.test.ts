import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { clearSignedUrls } from '@/lib/signed-url-cache'
import { FEED_PAGE_SIZE, PHOTO_URL_SECONDS, supabaseFeedService } from './supabase-feed-service'

const from = vi.hoisted(() => vi.fn())
const createSignedUrls = vi.hoisted(() => vi.fn())
const remove = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({
  getSupabase: () => ({ from, storage: { from: () => ({ createSignedUrls, remove }) } }),
}))

/** A signed link per path, as the storage API answers a batch request. */
function signedItem(path: string, error: unknown = null) {
  return {
    path,
    signedUrl: error ? '' : `https://signed.example.test/${path}`,
    error,
  }
}

type Result = { data: unknown; error: unknown }

/**
 * A stand-in for one table query. Every filter returns the same object, and awaiting it gives
 * `result`, which is how supabase-js queries behave.
 */
function builder(result: Result) {
  const api: Record<string, unknown> = {
    then: (onOk: (value: Result) => unknown, onFail: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(onOk, onFail),
  }
  for (const method of ['select', 'order', 'range', 'in', 'eq', 'insert', 'delete', 'match']) {
    api[method] = vi.fn(() => api)
  }
  return api
}

function useTables(tables: Record<string, ReturnType<typeof builder>>) {
  from.mockImplementation((table: string) => {
    const query = tables[table]
    if (!query) throw new Error(`unexpected table ${table}`)
    return query
  })
}

const ok = (data: unknown = null): Result => ({ data, error: null })
const fail = (code: string, message: string): Result => ({
  data: null,
  error: { code, message },
})

const POST_ROW = {
  id: 'post-1',
  author_id: 'user-1',
  kind: 'update',
  update_category: 'workout',
  showing_off_category: null,
  body: 'Ran 5 km',
  photo_path: 'user-1/photo.jpg',
  created_at: '2026-12-15T10:00:00Z',
  author: { display_name: 'Alice' },
}

beforeEach(() => {
  vi.resetAllMocks()
  clearSignedUrls()
  createSignedUrls.mockImplementation((paths: string[]) =>
    Promise.resolve({ data: paths.map((path) => signedItem(path)), error: null }),
  )
  remove.mockResolvedValue({ data: [], error: null })
})

describe('supabaseFeedService.listPosts', () => {
  it('maps posts with names, categories, photo links, reactions and comment counts', async () => {
    useTables({
      posts: builder(ok([POST_ROW])),
      reactions: builder(
        ok([
          { post_id: 'post-1', user_id: 'user-1', emoji: '🔥' },
          { post_id: 'post-1', user_id: 'user-2', emoji: '🔥' },
          { post_id: 'post-1', user_id: 'user-2', emoji: '💀' },
        ]),
      ),
      comments: builder(ok([{ post_id: 'post-1' }, { post_id: 'post-1' }])),
    })

    const page = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })

    expect(page.hasMore).toBe(false)
    expect(page.posts).toHaveLength(1)
    const [post] = page.posts
    expect(post).toEqual({
      id: 'post-1',
      kind: 'update',
      authorId: 'user-1',
      authorName: 'Alice',
      createdAt: '2026-12-15T10:00:00Z',
      updateCategory: 'workout',
      showingOffCategory: null,
      body: 'Ran 5 km',
      photoUrl: 'https://signed.example.test/user-1/photo.jpg',
      photoPath: 'user-1/photo.jpg',
      reactions: [
        { emoji: '🔥', count: 2, mine: true },
        { emoji: '💪', count: 0, mine: false },
        { emoji: '👏', count: 0, mine: false },
        { emoji: '😂', count: 0, mine: false },
        { emoji: '💀', count: 1, mine: false },
        { emoji: '🙌', count: 0, mine: false },
      ],
      commentCount: 2,
    })
  })

  it('signs every photo on the page in one request, for an hour', async () => {
    useTables({
      posts: builder(ok([POST_ROW, { ...POST_ROW, id: 'post-2', photo_path: 'user-2/two.jpg' }])),
      reactions: builder(ok([])),
      comments: builder(ok([])),
    })
    await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(createSignedUrls).toHaveBeenCalledWith(
      ['user-1/photo.jpg', 'user-2/two.jpg'],
      PHOTO_URL_SECONDS,
    )
    expect(PHOTO_URL_SECONDS).toBe(60 * 60)
  })

  it('reuses a fresh link on the next read, so the same photo is not signed again', async () => {
    useTables({
      posts: builder(ok([POST_ROW])),
      reactions: builder(ok([])),
      comments: builder(ok([])),
    })
    const first = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    const second = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(second.posts[0]?.photoUrl).toBe(first.posts[0]?.photoUrl)
  })

  it('signs again once a cached link is close to expiring', async () => {
    useTables({
      posts: builder(ok([POST_ROW])),
      reactions: builder(ok([])),
      comments: builder(ok([])),
    })
    await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    // Move the clock past the last ten minutes of the hour.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + PHOTO_URL_SECONDS * 1000 - 5 * 60_000)
    try {
      await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    } finally {
      vi.useRealTimers()
    }
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
  })

  it('never reuses one person’s link for another person', async () => {
    useTables({
      posts: builder(ok([POST_ROW])),
      reactions: builder(ok([])),
      comments: builder(ok([])),
    })
    await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    await supabaseFeedService.listPosts({ userId: 'user-2', offset: 0 })
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
  })

  it('tries the batch once more when the request fails, then gives up without failing the page', async () => {
    createSignedUrls
      .mockRejectedValueOnce(new Error('network blip'))
      .mockResolvedValueOnce({ data: [signedItem('user-1/photo.jpg')], error: null })
    useTables({
      posts: builder(ok([POST_ROW])),
      reactions: builder(ok([])),
      comments: builder(ok([])),
    })
    const page = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
    expect(page.posts[0]?.photoUrl).toBe('https://signed.example.test/user-1/photo.jpg')

    clearSignedUrls()
    createSignedUrls.mockRejectedValue(new Error('storage is down'))
    const fallback = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    expect(fallback.posts[0]).toMatchObject({ photoUrl: null, photoPath: 'user-1/photo.jpg' })
  })

  it('reads one page of 20 with one extra row, and reports when there is more', async () => {
    const rows = Array.from({ length: FEED_PAGE_SIZE + 1 }, (_, index) => ({
      ...POST_ROW,
      id: `post-${index}`,
      photo_path: null,
    }))
    const posts = builder(ok(rows))
    useTables({ posts, reactions: builder(ok([])), comments: builder(ok([])) })

    const page = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 20 })

    expect(posts.range).toHaveBeenCalledWith(20, 20 + FEED_PAGE_SIZE)
    expect(posts.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(page.hasMore).toBe(true)
    expect(page.posts).toHaveLength(FEED_PAGE_SIZE)
    expect(createSignedUrls).not.toHaveBeenCalled()
  })

  it('shows no name for a post whose author cannot be read, and no photo when there is none', async () => {
    useTables({
      posts: builder(ok([{ ...POST_ROW, author: null, photo_path: null }])),
      reactions: builder(ok([])),
      comments: builder(ok([])),
    })
    const page = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    expect(page.posts[0]).toMatchObject({ authorName: null, photoUrl: null, photoPath: null })
  })

  it('still returns the other posts when one photo cannot be signed', async () => {
    createSignedUrls.mockImplementation((paths: string[]) =>
      Promise.resolve({
        data: paths.map((path) =>
          path === 'user-1/broken.jpg'
            ? signedItem(path, { message: 'not found' })
            : signedItem(path),
        ),
        error: null,
      }),
    )
    useTables({
      posts: builder(
        ok([
          { ...POST_ROW, id: 'post-1', photo_path: 'user-1/broken.jpg' },
          { ...POST_ROW, id: 'post-2', photo_path: 'user-1/ok.jpg' },
        ]),
      ),
      reactions: builder(ok([])),
      comments: builder(ok([])),
    })
    const page = await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    expect(page.posts.map((post) => [post.id, post.photoUrl])).toEqual([
      ['post-1', null],
      ['post-2', 'https://signed.example.test/user-1/ok.jpg'],
    ])
    expect(page.posts[0]?.photoPath).toBe('user-1/broken.jpg')
  })

  it('reads only the columns the feed needs: no email', async () => {
    const posts = builder(ok([]))
    useTables({ posts, reactions: builder(ok([])), comments: builder(ok([])) })
    await supabaseFeedService.listPosts({ userId: 'user-1', offset: 0 })
    const columns = (posts.select as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string
    expect(columns).toContain('display_name')
    expect(columns).not.toMatch(/email/)
  })

  it('throws a safe AppError, never the server text', async () => {
    useTables({ posts: builder(fail('42501', 'secret row detail')) })
    const failure = await supabaseFeedService
      .listPosts({ userId: 'user-1', offset: 0 })
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})

describe('supabaseFeedService.setReaction', () => {
  it('adds the reaction for the signed-in person', async () => {
    const reactions = builder(ok(null))
    useTables({ reactions })
    await supabaseFeedService.setReaction({
      userId: 'user-1',
      postId: 'post-1',
      emoji: '🔥',
      on: true,
    })
    expect(reactions.insert).toHaveBeenCalledWith({
      post_id: 'post-1',
      user_id: 'user-1',
      emoji: '🔥',
    })
  })

  it('treats an already-present reaction as done', async () => {
    useTables({ reactions: builder(fail('23505', 'duplicate key value')) })
    await expect(
      supabaseFeedService.setReaction({
        userId: 'user-1',
        postId: 'post-1',
        emoji: '🔥',
        on: true,
      }),
    ).resolves.toBeUndefined()
  })

  it('removes only the signed-in person’s reaction with that emoji', async () => {
    const reactions = builder(ok(null))
    useTables({ reactions })
    await supabaseFeedService.setReaction({
      userId: 'user-1',
      postId: 'post-1',
      emoji: '💀',
      on: false,
    })
    expect(reactions.delete).toHaveBeenCalled()
    expect(reactions.match).toHaveBeenCalledWith({
      post_id: 'post-1',
      user_id: 'user-1',
      emoji: '💀',
    })
  })

  it('throws a safe AppError for other failures', async () => {
    useTables({ reactions: builder(fail('XX000', 'raw detail')) })
    const failure = await supabaseFeedService
      .setReaction({ userId: 'user-1', postId: 'post-1', emoji: '🔥', on: true })
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).message).not.toContain('raw detail')
  })
})

describe('supabaseFeedService comments', () => {
  it('lists comments with the author’s name and no email', async () => {
    useTables({
      comments: builder(
        ok([
          {
            id: 'c1',
            author_id: 'user-2',
            body: 'Nice one',
            created_at: '2026-12-15T11:00:00Z',
            author: { display_name: 'Bob' },
          },
        ]),
      ),
    })
    const comments = await supabaseFeedService.listComments({ postId: 'post-1' })
    expect(comments).toEqual([
      {
        id: 'c1',
        authorId: 'user-2',
        authorName: 'Bob',
        body: 'Nice one',
        createdAt: '2026-12-15T11:00:00Z',
      },
    ])
  })

  it('inserts a comment as the signed-in person', async () => {
    const comments = builder(ok(null))
    useTables({ comments })
    await supabaseFeedService.addComment({ userId: 'user-1', postId: 'post-1', body: 'Well done' })
    expect(comments.insert).toHaveBeenCalledWith({
      post_id: 'post-1',
      author_id: 'user-1',
      body: 'Well done',
    })
  })
})

describe('supabaseFeedService.deletePost', () => {
  it('deletes the row, then removes its photo', async () => {
    const posts = builder(ok([{ id: 'post-1' }]))
    useTables({ posts })
    await supabaseFeedService.deletePost({ postId: 'post-1', photoPath: 'user-1/photo.jpg' })
    expect(posts.delete).toHaveBeenCalled()
    expect(posts.eq).toHaveBeenCalledWith('id', 'post-1')
    expect(remove).toHaveBeenCalledWith(['user-1/photo.jpg'])
  })

  it('reports not found, and removes no photo, when no row was deleted', async () => {
    useTables({ posts: builder(ok([])) })
    const failure = await supabaseFeedService
      .deletePost({ postId: 'post-1', photoPath: 'user-1/photo.jpg' })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('not_found')
    expect(remove).not.toHaveBeenCalled()
  })

  it('still counts the delete as done when the photo cannot be removed', async () => {
    useTables({ posts: builder(ok([{ id: 'post-1' }])) })
    remove.mockRejectedValue(new Error('storage is down'))
    await expect(
      supabaseFeedService.deletePost({ postId: 'post-1', photoPath: 'user-1/photo.jpg' }),
    ).resolves.toBeUndefined()
  })
})
