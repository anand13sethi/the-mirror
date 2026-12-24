import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth'
import { AppError } from '@/lib/errors'
import { PERSIST_MAX_AGE_MS } from '@/lib/query/persist'
import { forgetSignedUrl } from '@/lib/signed-url-cache'
import { feedKeys } from '../feed-keys'
import { isFiltered, normalizeFilters } from '../filters'
import {
  cancelPostReads,
  dropPost,
  findPost,
  patchPost,
  restorePosts,
  snapshotPosts,
} from '../post-cache'
import { reactedPost } from '../reactions-cache'
import type { FeedCursor, FeedFilters, FeedPost, PollOption, ReactionEmoji } from '../types'
import { NO_FILTERS } from '../types'
import { useFeedService } from './feed-service-context'

export { feedKeys }

const REACTION_UNDONE = "Couldn't send your reaction, so it was undone."
const DELETE_FAILED = "Couldn't delete the post. It's back in the feed."
const VOTE_UNDONE = "Couldn't save your vote, so it was undone."

function requireUserId(userId: string | null): string {
  if (userId === null) throw new AppError('auth')
  return userId
}

/** Where the page after this one starts: just older than the last post on it. */
function cursorAfter(lastPost: FeedPost | undefined): FeedCursor | undefined {
  return lastPost ? { createdAt: lastPost.createdAt, id: lastPost.id } : undefined
}

/**
 * Pages of posts, newest first, narrowed by `filters`. Runs only when `enabled` says the caller may
 * read the feed. Pages follow "older than the last post seen", so a post added or deleted while
 * someone scrolls never repeats or skips one. Only the unfiltered feed is kept on the device.
 */
export function useFeedPosts(enabled: boolean, filters: FeedFilters = NO_FILTERS) {
  const { user } = useAuth()
  const service = useFeedService()
  const userId = user?.id ?? null
  const active = normalizeFilters(filters)
  return useInfiniteQuery({
    queryKey: isFiltered(active) ? feedKeys.filtered(userId, active) : feedKeys.posts(userId),
    queryFn: ({ pageParam }) =>
      service.listPosts({ userId: requireUserId(userId), filters: active, cursor: pageParam }),
    gcTime: isFiltered(active) ? undefined : PERSIST_MAX_AGE_MS,
    initialPageParam: null as FeedCursor | null,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? cursorAfter(lastPage.posts.at(-1)) : undefined,
    enabled: enabled && userId !== null,
  })
}

/**
 * One post by id, for the post page. A post already in the feed shows at once while the page reads
 * its own copy, so opening a post from the feed never waits. A post that is deleted, or that the
 * person cannot read, answers `null` instead of failing: there is nothing to retry.
 */
export function usePost(postId: string, enabled: boolean) {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: feedKeys.post(userId, postId),
    queryFn: async (): Promise<FeedPost | null> => {
      try {
        return await service.getPost({ userId: requireUserId(userId), postId })
      } catch (error) {
        if (error instanceof AppError && error.code === 'not_found') return null
        throw error
      }
    },
    initialData: () => findPost(queryClient, userId, postId),
    // Whatever came from the feed is as old as the feed, so read the post itself anyway.
    initialDataUpdatedAt: 0,
    enabled: enabled && userId !== null,
  })
}

/**
 * Reactions, deletes, photo links and votes, each changing only the post it belongs to.
 *
 * A reaction shows at once in every cached copy of the post. Reactions to one post are sent one
 * after another, so a quick on-off pair always lands in the order it was tapped. One that fails is
 * undone with a short message. When the last reaction in a burst has settled, only the reactions of
 * the posts that were touched are read again, so the counts and names come from the database.
 *
 * A delete takes the post out of the feed at once and puts it back, with a message, if it fails.
 */
export function useFeedActions() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  // The last request sent for each post. The next one waits for it, whatever its outcome.
  const sentPerPost = useRef(new Map<string, Promise<void>>())
  // Reactions still on their way, across all posts.
  const inFlight = useRef(0)
  // Counts every tap, so a read that started before the latest tap is not allowed to overwrite it.
  const taps = useRef(0)
  const touched = useRef(new Set<string>())
  // Posts whose photo link has already been signed again once.
  const resigned = useRef(new Set<string>())

  const reloadReactions = useCallback(async () => {
    const postIds = [...touched.current]
    touched.current.clear()
    if (postIds.length === 0) return
    const seen = taps.current
    try {
      const reactions = await service.listReactions({
        userId: requireUserId(userId),
        postIds,
      })
      if (taps.current !== seen) {
        // A tap came in while the read was on its way: it will read these posts again.
        for (const postId of postIds) touched.current.add(postId)
        return
      }
      for (const postId of postIds) {
        const summary = reactions[postId]
        if (summary)
          patchPost(queryClient, userId, postId, (post) => ({ ...post, reactions: summary }))
      }
    } catch {
      // The counts shown are the ones just tapped; the next read of the feed corrects them.
    }
  }, [queryClient, service, userId])

  /** Shows the reaction now, then sends it. The caller passes the state it wants (`on`). */
  const toggleReaction = useCallback(
    (postId: string, emoji: ReactionEmoji, on: boolean) => {
      taps.current += 1
      touched.current.add(postId)
      // A read that is still on its way would overwrite this tap with the older count: drop it.
      void cancelPostReads(queryClient, userId)
      patchPost(queryClient, userId, postId, (post) => reactedPost(post, emoji, on))

      inFlight.current += 1
      const previous = sentPerPost.current.get(postId) ?? Promise.resolve()
      const next = previous
        .catch(() => undefined)
        .then(() => service.setReaction({ userId: requireUserId(userId), postId, emoji, on }))
      sentPerPost.current.set(postId, next)
      next
        .catch(() => {
          patchPost(queryClient, userId, postId, (post) => reactedPost(post, emoji, !on))
          toast.error(REACTION_UNDONE)
        })
        .finally(() => {
          inFlight.current -= 1
          if (inFlight.current === 0) void reloadReactions()
        })
    },
    [queryClient, reloadReactions, service, userId],
  )

  /**
   * Takes the post out of the feed now and deletes it behind the scenes. The photo is removed by
   * the database's cleanup queue, not here. Resolves to whether the delete went through.
   */
  const removePost = useCallback(
    async (postId: string): Promise<boolean> => {
      await cancelPostReads(queryClient, userId)
      const snapshot = snapshotPosts(queryClient, userId)
      dropPost(queryClient, userId, postId)
      toast('Post deleted')
      try {
        await service.deletePost({ postId })
        return true
      } catch {
        restorePosts(queryClient, snapshot)
        toast.error(DELETE_FAILED)
        return false
      }
    },
    [queryClient, service, userId],
  )

  /**
   * A photo link stopped working: sign this one again and swap it in, without reading the feed
   * again. Tried once per post, so a photo that is really gone does not loop.
   */
  const resignPhoto = useCallback(
    async (postId: string, photoPath: string | null) => {
      if (!photoPath || resigned.current.has(postId)) return
      resigned.current.add(postId)
      forgetSignedUrl(requireUserId(userId), photoPath)
      const photoUrl = await service.signPhoto({ userId: requireUserId(userId), path: photoPath })
      patchPost(queryClient, userId, postId, (post) => ({ ...post, photoUrl }))
    },
    [queryClient, service, userId],
  )

  return { toggleReaction, removePost, resignPhoto }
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

/**
 * Adds a comment, then reads that one thread again and adds one to the post's count where it is
 * cached. Nothing else in the feed is read.
 */
export function useAddComment() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: ({
      postId,
      body,
      mentionIds,
    }: {
      postId: string
      body: string
      mentionIds: string[]
    }) => service.addComment({ userId: requireUserId(userId), postId, body, mentionIds }),
    onSuccess: (_result, { postId }) => {
      patchPost(queryClient, userId, postId, (post) => ({
        ...post,
        commentCount: post.commentCount + 1,
      }))
      return queryClient.invalidateQueries({ queryKey: feedKeys.comments(userId, postId) })
    },
  })
}

/** Deletes a comment (its author, or the Ghost), then takes one off the post's count. */
export function useDeleteComment() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: ({ commentId }: { postId: string; commentId: string }) =>
      service.deleteComment({ commentId }),
    onSuccess: (_result, { postId, commentId }) => {
      queryClient.setQueryData<{ id: string }[]>(feedKeys.comments(userId, postId), (comments) =>
        comments?.filter((comment) => comment.id !== commentId),
      )
      patchPost(queryClient, userId, postId, (post) => ({
        ...post,
        commentCount: Math.max(0, post.commentCount - 1),
      }))
    },
  })
}

/** Changes the text of the signed-in person's own post, and shows it edited everywhere it is cached. */
export function useEditPost() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: ({ postId, body }: { postId: string; body: string }) =>
      service.editPost({ postId, body }),
    onSuccess: ({ body, editedAt }, { postId }) =>
      patchPost(queryClient, userId, postId, (post) => ({ ...post, body, editedAt })),
  })
}

/** What a poll looks like once `userId` has chosen `optionId`: their old vote moves. */
function withVote(
  poll: PollOption[],
  voter: { userId: string; name: string },
  optionId: string,
): PollOption[] {
  return poll.map((option) => {
    const others = option.voters.filter((existing) => existing.userId !== voter.userId)
    return { ...option, voters: option.id === optionId ? [...others, voter] : others }
  })
}

/** Votes (or changes the vote) at once, and puts the old vote back, with a message, if it fails. */
export function useVotePoll() {
  const { user } = useAuth()
  const service = useFeedService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: ({ optionId }: { postId: string; optionId: string }) =>
      service.votePoll({ optionId }),
    onMutate: async ({ postId, optionId }) => {
      await cancelPostReads(queryClient, userId)
      const before = findPost(queryClient, userId, postId)?.poll ?? null
      if (userId) {
        const voter = { userId, name: user?.displayName ?? '' }
        patchPost(queryClient, userId, postId, (post) =>
          post.poll ? { ...post, poll: withVote(post.poll, voter, optionId) } : post,
        )
      }
      return { before }
    },
    onError: (_error, { postId }, context) => {
      patchPost(queryClient, userId, postId, (post) => ({ ...post, poll: context?.before ?? null }))
      toast.error(VOTE_UNDONE)
    },
  })
}
