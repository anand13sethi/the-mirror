import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { AppError } from '@/lib/errors'
import type { FeedPost, ReactionEmoji } from '../types'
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
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) =>
      lastPage.hasMore ? pages.reduce((total, page) => total + page.posts.length, 0) : undefined,
    enabled: enabled && userId !== null,
  })
}

/**
 * Reactions and deletes, as mutations. Whatever happens, the feed is read again so counts and
 * the list come from the database, not from a guess.
 */
export function useFeedActions() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  const refresh = () => queryClient.invalidateQueries({ queryKey: feedKeys.all(userId) })

  const react = useMutation({
    mutationFn: (input: { postId: string; emoji: ReactionEmoji; on: boolean }) =>
      service.setReaction({ userId: requireUserId(userId), ...input }),
    onSettled: refresh,
  })

  const remove = useMutation({
    mutationFn: (post: Pick<FeedPost, 'id' | 'photoPath'>) =>
      service.deletePost({ postId: post.id, photoPath: post.photoPath }),
    onSettled: refresh,
  })

  return { react, remove }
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
