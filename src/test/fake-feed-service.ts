import { vi } from 'vitest'
import type { FeedComment, FeedPage, FeedPost, FeedService } from '@/features/feed'

type Data = {
  /** Each inner array is one page of posts, in order. */
  pages?: FeedPost[][]
  comments?: FeedComment[]
}

/** Answers the page that starts at `offset`; `hasMore` is true until the last page. */
function pageAt(pages: FeedPost[][], offset: number): FeedPage {
  let start = 0
  for (const [index, posts] of pages.entries()) {
    if (start === offset) return { posts, hasMore: index < pages.length - 1 }
    start += posts.length
  }
  return { posts: [], hasMore: false }
}

/** A controllable FeedService for tests. It answers with the given data; every call is a spy. */
export function fakeFeedService({ pages = [], comments = [] }: Data = {}) {
  return {
    listPosts: vi.fn<FeedService['listPosts']>(({ offset }) =>
      Promise.resolve(pageAt(pages, offset)),
    ),
    setReaction: vi.fn<FeedService['setReaction']>(() => Promise.resolve()),
    listComments: vi.fn<FeedService['listComments']>(() => Promise.resolve(comments)),
    addComment: vi.fn<FeedService['addComment']>(() => Promise.resolve()),
    deletePost: vi.fn<FeedService['deletePost']>(() => Promise.resolve()),
  }
}
