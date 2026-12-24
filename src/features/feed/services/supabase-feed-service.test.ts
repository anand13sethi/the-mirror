import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { clearSignedUrls } from '@/lib/signed-url-cache'
import { NO_FILTERS } from '../types'
import { FEED_PAGE_SIZE, PHOTO_URL_SECONDS, supabaseFeedService } from './supabase-feed-service'

const from = vi.hoisted(() => vi.fn())
const rpc = vi.hoisted(() => vi.fn())
const createSignedUrls = vi.hoisted(() => vi.fn())
const createSignedUrl = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({
  getSupabase: () => ({
    from,
    rpc,
    storage: { from: () => ({ createSignedUrls, createSignedUrl }) },
  }),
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
  for (const method of [
    'select',
    'order',
    'limit',
    'in',
    'eq',
    'ilike',
    'or',
    'insert',
    'update',
    'delete',
    'match',
  ]) {
    api[method] = vi.fn(() => api)
  }
  api.maybeSingle = vi.fn(() =>
    Promise.resolve({
      ...result,
      data: Array.isArray(result.data) ? ((result.data[0] as unknown) ?? null) : result.data,
    }),
  )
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

const NO_REACTIONS: unknown[] = []

const POST_ROW = {
  id: 'post-1',
  author_id: 'user-1',
  kind: 'update',
  update_category: 'workout',
  showing_off_category: null,
  body: 'Ran 5 km',
  photo_path: 'user-1/photo.jpg',
  created_at: '2026-12-15T10:00:00.123456+00:00',
  edited_at: null,
  recap_week: null,
  recap_awards: null,
  author: { display_name: 'Alice' },
  reactions: NO_REACTIONS,
  comments: [{ count: 0 }],
  poll_options: [],
}

beforeEach(() => {
  vi.resetAllMocks()
  clearSignedUrls()
  createSignedUrls.mockImplementation((paths: string[]) =>
    Promise.resolve({ data: paths.map((path) => signedItem(path)), error: null }),
  )
})

const first = (input: { userId?: string } = {}) => ({
  userId: input.userId ?? 'user-1',
  filters: NO_FILTERS,
  cursor: null,
})

describe('supabaseFeedService.listPosts', () => {
  it('maps a post with its name, categories, photo link, reactions, names and comment count', async () => {
    useTables({
      posts: builder(
        ok([
          {
            ...POST_ROW,
            edited_at: '2026-12-15T10:05:00+00:00',
            comments: [{ count: 2 }],
            reactions: [
              { user_id: 'user-1', emoji: '🔥', reactor: { display_name: 'Alice' } },
              { user_id: 'user-2', emoji: '🔥', reactor: { display_name: 'Bob' } },
              { user_id: 'user-2', emoji: '💀', reactor: { display_name: 'Bob' } },
              { user_id: 'user-3', emoji: '💀', reactor: null },
            ],
          },
        ]),
      ),
    })

    const page = await supabaseFeedService.listPosts(first())

    expect(page.hasMore).toBe(false)
    expect(page.posts).toHaveLength(1)
    expect(page.posts[0]).toEqual({
      id: 'post-1',
      kind: 'update',
      authorId: 'user-1',
      authorName: 'Alice',
      createdAt: '2026-12-15T10:00:00.123456+00:00',
      editedAt: '2026-12-15T10:05:00+00:00',
      updateCategory: 'workout',
      showingOffCategory: null,
      body: 'Ran 5 km',
      photoUrl: 'https://signed.example.test/user-1/photo.jpg',
      photoPath: 'user-1/photo.jpg',
      reactions: [
        // The signed-in person is counted but not named: the screen says "You".
        { emoji: '🔥', count: 2, mine: true, names: ['Bob'] },
        { emoji: '💪', count: 0, mine: false, names: [] },
        { emoji: '👏', count: 0, mine: false, names: [] },
        { emoji: '😂', count: 0, mine: false, names: [] },
        // A reactor whose profile cannot be read still counts, without a name.
        { emoji: '💀', count: 2, mine: false, names: ['Bob'] },
        { emoji: '🙌', count: 0, mine: false, names: [] },
      ],
      commentCount: 2,
      poll: null,
      recap: null,
    })
  })

  it('reads a page in one request for the posts, with everything embedded', async () => {
    const posts = builder(ok([{ ...POST_ROW, photo_path: null }]))
    useTables({ posts })
    await supabaseFeedService.listPosts(first())
    expect(from).toHaveBeenCalledTimes(1)
    expect(from).toHaveBeenCalledWith('posts')
    const columns = (posts.select as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string
    for (const embedded of ['reactions(', 'comments(count)', 'poll_options(', 'poll_votes(']) {
      expect(columns).toContain(embedded)
    }
    expect(columns).toContain('display_name')
    expect(columns).not.toMatch(/email/)
  })

  it('maps a poll with its options in order and each voter by name', async () => {
    useTables({
      posts: builder(
        ok([
          {
            ...POST_ROW,
            kind: 'poll',
            update_category: null,
            photo_path: null,
            body: 'Walk when?',
            poll_options: [
              { id: 'o2', sort_order: 2, label: 'Evening', poll_votes: [] },
              {
                id: 'o1',
                sort_order: 1,
                label: 'Morning',
                poll_votes: [
                  { user_id: 'user-2', voter: { display_name: 'Bob' } },
                  { user_id: 'user-3', voter: null },
                ],
              },
            ],
          },
        ]),
      ),
    })
    const { posts } = await supabaseFeedService.listPosts(first())
    expect(posts[0]?.poll).toEqual([
      {
        id: 'o1',
        label: 'Morning',
        voters: [
          { userId: 'user-2', name: 'Bob' },
          { userId: 'user-3', name: null },
        ],
      },
      { id: 'o2', label: 'Evening', voters: [] },
    ])
  })

  it('maps a recap with its awards and drops anything it does not recognise', async () => {
    useTables({
      posts: builder(
        ok([
          {
            ...POST_ROW,
            kind: 'recap',
            author_id: null,
            author: null,
            update_category: null,
            photo_path: null,
            body: '',
            recap_week: '2026-12-21',
            recap_awards: [
              { award: 'most_hyped', value: 7, winners: [{ name: 'Bob', post_id: 'post-9' }] },
              { award: 'couch_mvp', value: 0, winners: [{ name: 'Alice' }, { name: 'Bob' }] },
              { award: 'a_future_award', value: 1, winners: [{ name: 'Bob' }] },
              { award: 'sleep_champion', value: 'many', winners: [] },
            ],
          },
        ]),
      ),
    })
    const { posts } = await supabaseFeedService.listPosts(first())
    expect(posts[0]).toMatchObject({ kind: 'recap', authorId: null, authorName: null })
    expect(posts[0]?.recap).toEqual({
      week: '2026-12-21',
      awards: [
        { award: 'most_hyped', value: 7, winners: [{ name: 'Bob', postId: 'post-9' }] },
        {
          award: 'couch_mvp',
          value: 0,
          winners: [
            { name: 'Alice', postId: null },
            { name: 'Bob', postId: null },
          ],
        },
      ],
    })
  })

  it('pages by "older than the last post seen", on created_at and id', async () => {
    const posts = builder(ok([]))
    useTables({ posts })
    await supabaseFeedService.listPosts({
      ...first(),
      cursor: { createdAt: '2026-12-15T10:00:00.123456+00:00', id: 'post-9' },
    })
    expect(posts.or).toHaveBeenCalledWith(
      'created_at.lt.2026-12-15T10:00:00.123456+00:00,and(created_at.eq.2026-12-15T10:00:00.123456+00:00,id.lt.post-9)',
    )
    expect(posts.order).toHaveBeenNthCalledWith(1, 'created_at', { ascending: false })
    expect(posts.order).toHaveBeenNthCalledWith(2, 'id', { ascending: false })
  })

  it('reads the first page with no cursor condition', async () => {
    const posts = builder(ok([]))
    useTables({ posts })
    await supabaseFeedService.listPosts(first())
    expect(posts.or).not.toHaveBeenCalled()
  })

  it('reads 20 with one extra row, and reports when there is more', async () => {
    const rows = Array.from({ length: FEED_PAGE_SIZE + 1 }, (_, index) => ({
      ...POST_ROW,
      id: `post-${index}`,
      photo_path: null,
    }))
    const posts = builder(ok(rows))
    useTables({ posts })

    const page = await supabaseFeedService.listPosts(first())

    expect(posts.limit).toHaveBeenCalledWith(FEED_PAGE_SIZE + 1)
    expect(page.hasMore).toBe(true)
    expect(page.posts).toHaveLength(FEED_PAGE_SIZE)
    expect(createSignedUrls).not.toHaveBeenCalled()
  })

  it('narrows by category, member and text on the server', async () => {
    const posts = builder(ok([]))
    useTables({ posts })
    await supabaseFeedService.listPosts({
      ...first(),
      filters: {
        category: { type: 'update', category: 'personal_best' },
        authorId: 'user-2',
        search: '  50% done_  ',
      },
    })
    expect(posts.eq).toHaveBeenCalledWith('update_category', 'personal_best')
    expect(posts.eq).toHaveBeenCalledWith('author_id', 'user-2')
    // The search is trimmed and its wildcard characters are escaped.
    expect(posts.ilike).toHaveBeenCalledWith('body', '%50\\% done\\_%')
  })

  it.each([
    [{ type: 'showing_off', category: 'hair' }, 'showing_off_category', 'hair'],
    [{ type: 'poll' }, 'kind', 'poll'],
    [{ type: 'checkin' }, 'kind', 'checkin'],
  ] as const)('filters %j by %s', async (category, column, value) => {
    const posts = builder(ok([]))
    useTables({ posts })
    await supabaseFeedService.listPosts({
      ...first(),
      filters: { ...NO_FILTERS, category },
    })
    expect(posts.eq).toHaveBeenCalledWith(column, value)
  })

  it('signs every photo on the page in one request, for one hour', async () => {
    useTables({
      posts: builder(ok([POST_ROW, { ...POST_ROW, id: 'post-2', photo_path: 'user-2/two.jpg' }])),
    })
    await supabaseFeedService.listPosts(first())
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(createSignedUrls).toHaveBeenCalledWith(
      ['user-1/photo.jpg', 'user-2/two.jpg'],
      PHOTO_URL_SECONDS,
    )
    expect(PHOTO_URL_SECONDS).toBe(60 * 60)
  })

  it('reuses a fresh link on the next read, so the same photo is not signed again', async () => {
    useTables({ posts: builder(ok([POST_ROW])) })
    const firstPage = await supabaseFeedService.listPosts(first())
    const second = await supabaseFeedService.listPosts(first())
    expect(createSignedUrls).toHaveBeenCalledTimes(1)
    expect(second.posts[0]?.photoUrl).toBe(firstPage.posts[0]?.photoUrl)
  })

  it('signs again once a cached link is close to expiring', async () => {
    useTables({ posts: builder(ok([POST_ROW])) })
    await supabaseFeedService.listPosts(first())
    // Move the clock past the last ten minutes of the hour.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.now() + PHOTO_URL_SECONDS * 1000 - 5 * 60_000)
    try {
      await supabaseFeedService.listPosts(first())
    } finally {
      vi.useRealTimers()
    }
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
  })

  it('never reuses one person’s link for another person', async () => {
    useTables({ posts: builder(ok([POST_ROW])) })
    await supabaseFeedService.listPosts(first())
    await supabaseFeedService.listPosts(first({ userId: 'user-2' }))
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
  })

  it('tries the batch once more when the request fails, then gives up without failing the page', async () => {
    createSignedUrls
      .mockRejectedValueOnce(new Error('network blip'))
      .mockResolvedValueOnce({ data: [signedItem('user-1/photo.jpg')], error: null })
    useTables({ posts: builder(ok([POST_ROW])) })
    const page = await supabaseFeedService.listPosts(first())
    expect(createSignedUrls).toHaveBeenCalledTimes(2)
    expect(page.posts[0]?.photoUrl).toBe('https://signed.example.test/user-1/photo.jpg')

    clearSignedUrls()
    createSignedUrls.mockRejectedValue(new Error('storage is down'))
    const fallback = await supabaseFeedService.listPosts(first())
    expect(fallback.posts[0]).toMatchObject({ photoUrl: null, photoPath: 'user-1/photo.jpg' })
  })

  it('shows no name for a post whose author cannot be read, and no photo when there is none', async () => {
    useTables({ posts: builder(ok([{ ...POST_ROW, author: null, photo_path: null }])) })
    const page = await supabaseFeedService.listPosts(first())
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
    })
    const page = await supabaseFeedService.listPosts(first())
    expect(page.posts.map((post) => [post.id, post.photoUrl])).toEqual([
      ['post-1', null],
      ['post-2', 'https://signed.example.test/user-1/ok.jpg'],
    ])
    expect(page.posts[0]?.photoPath).toBe('user-1/broken.jpg')
  })

  it('throws a safe AppError, never the server text', async () => {
    useTables({ posts: builder(fail('42501', 'secret row detail')) })
    const failure = await supabaseFeedService.listPosts(first()).catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})

describe('supabaseFeedService.getPost', () => {
  it('reads one post by id, in the same shape as a page', async () => {
    const posts = builder(ok([{ ...POST_ROW, comments: [{ count: 3 }] }]))
    useTables({ posts })
    const post = await supabaseFeedService.getPost({ userId: 'user-1', postId: 'post-1' })
    expect(posts.eq).toHaveBeenCalledWith('id', 'post-1')
    expect(post).toMatchObject({ id: 'post-1', commentCount: 3, authorName: 'Alice' })
  })

  it('says not found for a post that is gone or hidden', async () => {
    useTables({ posts: builder(ok([])) })
    const failure = await supabaseFeedService
      .getPost({ userId: 'user-1', postId: 'post-1' })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('not_found')
  })
})

describe('supabaseFeedService.listReactions', () => {
  it('reads only the reactions of the posts asked for, with names', async () => {
    const reactions = builder(
      ok([{ post_id: 'post-1', user_id: 'user-2', emoji: '👏', reactor: { display_name: 'Bob' } }]),
    )
    useTables({ reactions })
    const result = await supabaseFeedService.listReactions({
      userId: 'user-1',
      postIds: ['post-1', 'post-2'],
    })
    expect(reactions.in).toHaveBeenCalledWith('post_id', ['post-1', 'post-2'])
    expect(result['post-1']?.find((reaction) => reaction.emoji === '👏')).toEqual({
      emoji: '👏',
      count: 1,
      mine: false,
      names: ['Bob'],
    })
    // A post with none still has all six.
    expect(result['post-2']).toHaveLength(6)
  })

  it('asks for nothing when there are no posts', async () => {
    expect(await supabaseFeedService.listReactions({ userId: 'user-1', postIds: [] })).toEqual({})
    expect(from).not.toHaveBeenCalled()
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

  it('inserts a comment as the signed-in person, with no mention column when nobody is named', async () => {
    const comments = builder(ok(null))
    useTables({ comments })
    await supabaseFeedService.addComment({
      userId: 'user-1',
      postId: 'post-1',
      body: 'Well done',
      mentionIds: [],
    })
    expect(comments.insert).toHaveBeenCalledWith({
      post_id: 'post-1',
      author_id: 'user-1',
      body: 'Well done',
    })
  })

  it('stores the ids of the members named with @', async () => {
    const comments = builder(ok(null))
    useTables({ comments })
    await supabaseFeedService.addComment({
      userId: 'user-1',
      postId: 'post-1',
      body: '@Bob well done',
      mentionIds: ['user-2'],
    })
    expect(comments.insert).toHaveBeenCalledWith({
      post_id: 'post-1',
      author_id: 'user-1',
      body: '@Bob well done',
      mention_ids: ['user-2'],
    })
  })

  it('deletes a comment by id, and says not found when no row was deleted', async () => {
    const comments = builder(ok([{ id: 'c1' }]))
    useTables({ comments })
    await supabaseFeedService.deleteComment({ commentId: 'c1' })
    expect(comments.eq).toHaveBeenCalledWith('id', 'c1')

    useTables({ comments: builder(ok([])) })
    const failure = await supabaseFeedService
      .deleteComment({ commentId: 'c1' })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('not_found')
  })
})

describe('supabaseFeedService.deletePost', () => {
  it('deletes the row and nothing else: the photo is removed by the database queue', async () => {
    const posts = builder(ok([{ id: 'post-1' }]))
    useTables({ posts })
    await supabaseFeedService.deletePost({ postId: 'post-1' })
    expect(posts.delete).toHaveBeenCalled()
    expect(posts.eq).toHaveBeenCalledWith('id', 'post-1')
    expect(createSignedUrls).not.toHaveBeenCalled()
  })

  it('reports not found when no row was deleted', async () => {
    useTables({ posts: builder(ok([])) })
    const failure = await supabaseFeedService
      .deletePost({ postId: 'post-1' })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('not_found')
  })
})

describe('supabaseFeedService.editPost', () => {
  it('changes only the text and returns what the database stored', async () => {
    const posts = builder(ok([{ body: 'New text', edited_at: '2026-12-15T10:05:00+00:00' }]))
    useTables({ posts })
    const result = await supabaseFeedService.editPost({ postId: 'post-1', body: 'New text' })
    expect(posts.update).toHaveBeenCalledWith({ body: 'New text' })
    expect(posts.eq).toHaveBeenCalledWith('id', 'post-1')
    expect(result).toEqual({ body: 'New text', editedAt: '2026-12-15T10:05:00+00:00' })
  })

  it('says the window is over when the database changes no row', async () => {
    useTables({ posts: builder(ok([])) })
    const failure = await supabaseFeedService
      .editPost({ postId: 'post-1', body: 'Late' })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).toBe('The 10 minutes to edit this post are over.')
  })
})

describe('supabaseFeedService.votePoll', () => {
  it('votes through the database function, which allows one vote per member', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await supabaseFeedService.votePoll({ optionId: 'o1' })
    expect(rpc).toHaveBeenCalledWith('vote_in_poll', { p_option: 'o1' })
  })

  it('throws a safe AppError when the vote is refused', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'raw detail' } })
    const failure = await supabaseFeedService
      .votePoll({ optionId: 'o1' })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('raw detail')
  })
})

describe('supabaseFeedService.signPhoto', () => {
  it('signs one photo for an hour and remembers the link', async () => {
    createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://signed.example.test/a' },
      error: null,
    })
    const url = await supabaseFeedService.signPhoto({ userId: 'user-1', path: 'user-1/a.jpg' })
    expect(url).toBe('https://signed.example.test/a')
    expect(createSignedUrl).toHaveBeenCalledWith('user-1/a.jpg', PHOTO_URL_SECONDS)
  })

  it('gives null, not an error, when the photo cannot be signed', async () => {
    createSignedUrl.mockResolvedValue({ data: null, error: { message: 'not found' } })
    expect(await supabaseFeedService.signPhoto({ userId: 'user-1', path: 'x.jpg' })).toBeNull()
    createSignedUrl.mockRejectedValue(new Error('offline'))
    expect(await supabaseFeedService.signPhoto({ userId: 'user-1', path: 'x.jpg' })).toBeNull()
  })
})
