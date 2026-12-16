import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import { useRef } from 'react'
import { useAuth } from '@/features/auth'
import { AppError } from '@/lib/errors'
import { PERSIST_MAX_AGE_MS } from '@/lib/query/persist'
import { applyReaction } from '../reactions-cache'
import type { FeedPage, FeedPost, ReactionEmoji } from '../types'
import { useFeedService } from './feed-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const feedKeys = {
  all: (userId: string | null) => ['feed', userId] as const,
  posts: (userId: string | null) => [...feedKeys.all(userId), 'posts'] as const,
  comments: (userId: string | null, postId: string) =>
    [...feedKeys.all(userId), 'comments', postId] as const,
}

function requireUserId(userId: string | null): string {
  if (userId === null) throw new AppError('auth')
  return userId
}

/** Pages of posts, newest first. Runs only when `enabled` says the caller may read the feed. */
export function useFeedPosts(enabled: boolean) {
  const { user } = useAuth()
  const service = useFeedService()
  const userId = user?.id ?? null
  return useInfiniteQuery({
    queryKey: feedKeys.posts(userId),
    queryFn: ({ pageParam }) =>
      service.listPosts({ userId: requireUserId(userId), offset: pageParam }),
    gcTime: PERSIST_MAX_AGE_MS,
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      lastPage.hasMore ? pages.reduce((total, page) => total + page.posts.length, 0) : undefined,
    enabled: enabled && userId !== null,
  })
}

/**
 * Reactions and deletes. A reaction shows at once in the cached feed, and only the post it belongs
 * to waits on the server. Reactions to one post are sent one after another, so a quick on-off pair
 * always lands in the order it was tapped. When the last reaction in a burst has settled, the feed
 * is read again once, so the counts come from the database even if a read overlapped the taps. A
 * delete reads the feed again when it settles.
 */
export function useFeedActions() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  const refresh = () => queryClient.invalidateQueries({ queryKey: feedKeys.posts(userId) })
  // The last request sent for each post. The next one waits for it, whatever its outcome.
  const sentPerPost = useRef(new Map<string, Promise<void>>())
  // Reactions still on their way, across all posts.
  const inFlight = useRef(0)

  const react = useMutation({
    mutationFn: ({ postId, emoji, on }: { postId: string; emoji: ReactionEmoji; on: boolean }) => {
      inFlight.current += 1
      const previous = sentPerPost.current.get(postId) ?? Promise.resolve()
      const next = previous
        .catch(() => undefined)
        .then(() => service.setReaction({ userId: requireUserId(userId), postId, emoji, on }))
      sentPerPost.current.set(postId, next)
      return next.finally(() => {
        inFlight.current -= 1
        if (inFlight.current === 0) void refresh()
      })
    },
  })

  /** Shows the reaction now, then sends it. The caller passes the state it wants (`on`). */
  function toggleReaction(postId: string, emoji: ReactionEmoji, on: boolean) {
    // A read that is still on its way would overwrite this tap with the older count: drop it.
    void queryClient.cancelQueries({ queryKey: feedKeys.posts(userId) })
    queryClient.setQueryData<InfiniteData<FeedPage>>(feedKeys.posts(userId), (data) =>
      applyReaction(data, postId, emoji, on),
    )
    react.mutate({ postId, emoji, on })
  }

  const remove = useMutation({
    mutationFn: (post: Pick<FeedPost, 'id' | 'photoPath'>) =>
      service.deletePost({ postId: post.id, photoPath: post.photoPath }),
    onSettled: () => refresh(),
  })

  return { react, remove, toggleReaction }
}

/** The comments on one post. Read only when the post's comments are open. */
export function useComments(postId: string, enabled: boolean) {
  const { user } = useAuth()
  const service = useFeedService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: feedKeys.comments(userId, postId),
    queryFn: () => service.listComments({ postId }),
    enabled: enabled && userId !== null,
  })
}

export function useAddComment() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: ({ postId, body }: { postId: string; body: string }) =>
      service.addComment({ userId: requireUserId(userId), postId, body }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: feedKeys.all(userId) }),
  })
}
