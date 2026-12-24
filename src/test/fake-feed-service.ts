import { vi } from 'vitest'
import type { FeedComment, FeedPage, FeedPost, FeedService } from '@/features/feed'
import { AppError } from '@/lib/errors'

type Data = {
  /** Each inner array is one page of posts, in order. */
  pages?: FeedPost[][]
  comments?: FeedComment[]
}

/** Answers the page after the post `cursor` names (the first page for none); `hasMore` until the last. */
function pageAfter(pages: FeedPost[][], cursorId: string | null): FeedPage {
  const start =
    cursorId === null ? 0 : pages.findIndex((posts) => posts.at(-1)?.id === cursorId) + 1
  const posts = pages[start]
  if (!posts || (cursorId !== null && start === 0)) return { posts: [], hasMore: false }
  return { posts, hasMore: start < pages.length - 1 }
}

/** A controllable FeedService for tests. It answers with the given data; every call is a spy. */
export function fakeFeedService({ pages = [], comments = [] }: Data = {}) {
  const all = () => pages.flat()
  return {
    listPosts: vi.fn<FeedService['listPosts']>(({ cursor }) =>
      Promise.resolve(pageAfter(pages, cursor?.id ?? null)),
    ),
    getPost: vi.fn<FeedService['getPost']>(({ postId }) => {
      const post = all().find((candidate) => candidate.id === postId)
      return post ? Promise.resolve(post) : Promise.reject(new AppError('not_found'))
    }),
    listReactions: vi.fn<FeedService['listReactions']>(({ postIds }) =>
      Promise.resolve(
        Object.fromEntries(
          postIds.flatMap((id) => {
            const post = all().find((candidate) => candidate.id === id)
            return post ? [[id, post.reactions]] : []
          }),
        ),
      ),
    ),
    setReaction: vi.fn<FeedService['setReaction']>(() => Promise.resolve()),
    listComments: vi.fn<FeedService['listComments']>(() => Promise.resolve(comments)),
    addComment: vi.fn<FeedService['addComment']>(() => Promise.resolve()),
    deleteComment: vi.fn<FeedService['deleteComment']>(() => Promise.resolve()),
    deletePost: vi.fn<FeedService['deletePost']>(() => Promise.resolve()),
    editPost: vi.fn<FeedService['editPost']>(({ body }) =>
      Promise.resolve({ body, editedAt: '2026-12-15T10:05:00Z' }),
    ),
    votePoll: vi.fn<FeedService['votePoll']>(() => Promise.resolve()),
    signPhoto: vi.fn<FeedService['signPhoto']>(({ path }) =>
      Promise.resolve(`https://signed.example.test/resigned/${path}`),
    ),
  }
}
