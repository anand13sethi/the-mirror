import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query'
import { feedKeys } from './feed-keys'
import type { FeedPage, FeedPost } from './types'

type FeedData = InfiniteData<FeedPage>

/** The cached lists that hold posts: the whole feed and each filtered view of it. */
function isPostList(queryKey: QueryKey): boolean {
  return queryKey[2] === 'posts' || queryKey[2] === 'filtered'
}

function isSinglePost(queryKey: QueryKey): boolean {
  return queryKey[2] === 'post'
}

/** Changes one post wherever the cache holds it. Every other post is the same object as before. */
export function mapPost(
  data: FeedData | undefined,
  postId: string,
  change: (post: FeedPost) => FeedPost,
): FeedData | undefined {
  if (!data) return data
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      posts: page.posts.map((post) => (post.id === postId ? change(post) : post)),
    })),
  }
}

/** Removes one post from a cached list. */
export function withoutPost(data: FeedData | undefined, postId: string): FeedData | undefined {
  if (!data) return data
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      posts: page.posts.filter((post) => post.id !== postId),
    })),
  }
}

/**
 * Changes one post in the feed, in every filtered view of it, and in the single-post view the post
 * page reads, so the screen it is on and the ones behind it agree.
 */
export function patchPost(
  queryClient: QueryClient,
  userId: string | null,
  postId: string,
  change: (post: FeedPost) => FeedPost,
) {
  const root = { queryKey: feedKeys.all(userId) }
  queryClient.setQueriesData<FeedData>(
    { ...root, predicate: (query) => isPostList(query.queryKey) },
    (data) => mapPost(data, postId, change),
  )
  queryClient.setQueriesData<FeedPost>(
    { ...root, predicate: (query) => isSinglePost(query.queryKey) },
    (post) => (post?.id === postId ? change(post) : post),
  )
}

/** The post as the cache holds it, from the single-post view or any list. */
export function findPost(
  queryClient: QueryClient,
  userId: string | null,
  postId: string,
): FeedPost | undefined {
  const single = queryClient.getQueryData<FeedPost>(feedKeys.post(userId, postId))
  if (single) return single
  const lists = queryClient.getQueriesData<FeedData>({
    queryKey: feedKeys.all(userId),
    predicate: (query) => isPostList(query.queryKey),
  })
  for (const [, data] of lists) {
    for (const page of data?.pages ?? []) {
      const found = page.posts.find((post) => post.id === postId)
      if (found) return found
    }
  }
  return undefined
}

/** Cached answers that hold posts, as they are now, so a failed delete can put them back. */
export type PostSnapshot = [QueryKey, unknown][]

export function snapshotPosts(queryClient: QueryClient, userId: string | null): PostSnapshot {
  return queryClient
    .getQueriesData({
      queryKey: feedKeys.all(userId),
      predicate: (query) => isPostList(query.queryKey) || isSinglePost(query.queryKey),
    })
    .filter(([, data]) => data !== undefined)
}

export function restorePosts(queryClient: QueryClient, snapshot: PostSnapshot) {
  for (const [queryKey, data] of snapshot) queryClient.setQueryData(queryKey, data)
}

/** Takes a post out of every list at once, and forgets its single-post view. */
export function dropPost(queryClient: QueryClient, userId: string | null, postId: string) {
  queryClient.setQueriesData<FeedData>(
    {
      queryKey: feedKeys.all(userId),
      predicate: (query) => isPostList(query.queryKey),
    },
    (data) => withoutPost(data, postId),
  )
  queryClient.removeQueries({ queryKey: feedKeys.post(userId, postId) })
}

/** Stops reads of the feed that are still on their way, so they cannot overwrite a change made now. */
export function cancelPostReads(queryClient: QueryClient, userId: string | null) {
  return queryClient.cancelQueries({
    queryKey: feedKeys.all(userId),
    predicate: (query) => isPostList(query.queryKey) || isSinglePost(query.queryKey),
  })
}
