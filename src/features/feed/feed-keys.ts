import type { FeedFilters } from './types'

/**
 * Query keys for this feature, scoped by user id so nothing carries over between people. Only the
 * unfiltered `posts` key is kept on the device (lib/query/persist.ts): a filtered feed and a single
 * post are read fresh.
 */
export const feedKeys = {
  all: (userId: string | null) => ['feed', userId] as const,
  posts: (userId: string | null) => [...feedKeys.all(userId), 'posts'] as const,
  filtered: (userId: string | null, filters: FeedFilters) =>
    [...feedKeys.all(userId), 'filtered', filters] as const,
  post: (userId: string | null, postId: string) =>
    [...feedKeys.all(userId), 'post', postId] as const,
  comments: (userId: string | null, postId: string) =>
    [...feedKeys.all(userId), 'comments', postId] as const,
}
