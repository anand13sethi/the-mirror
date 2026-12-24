import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { homeKeys } from '@/features/home'
import { CIRCLE_STALE_MS } from '@/lib/query/stale-times'
import { PENDING_LIMIT } from '../labels'
import type { Scores } from '../types'
import { useRatingsService } from './ratings-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const ratingKeys = {
  all: (userId: string | null) => ['ratings', userId] as const,
  summary: (userId: string | null, postId: string) =>
    [...ratingKeys.all(userId), 'summary', postId] as const,
  batches: (userId: string | null) => [...ratingKeys.all(userId), 'batch'] as const,
  batch: (userId: string | null, postIds: string[]) =>
    [...ratingKeys.batches(userId), postIds.join(',')] as const,
  pending: (userId: string | null) => [...ratingKeys.all(userId), 'pending'] as const,
}

/**
 * How long a post's summary counts as fresh. The feed reads every Showing Off post on the page in
 * one request and stores each answer under the post's own key, so the rating panel of that post
 * should not ask again straight away.
 */
const SUMMARY_FRESH_MS = 30_000

/**
 * One Showing Off post's ratings. Runs only once someone is signed in and Supabase is configured.
 * The Ghost and members read it; the database decides, and a refused read shows a safe message.
 * `ready` is false while the feed's batch read is still on its way, so the post does not ask
 * separately for an answer the batch is about to give.
 */
export function useRatingSummary(postId: string, ready = true) {
  const { user, status, isConfigured } = useAuth()
  const service = useRatingsService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: ratingKeys.summary(userId, postId),
    queryFn: () => service.getSummary({ postId }),
    enabled: ready && isConfigured && status === 'authenticated' && userId !== null,
    staleTime: SUMMARY_FRESH_MS,
  })
}

/**
 * The ratings of every Showing Off post on the page, in one read. Each post's answer is also stored
 * under its own key, so the rating panel of that post is answered from here. Ratings changed through
 * `useRatePost` invalidate everything under `ratingKeys.all`, so this is read again after a change.
 */
export function useRatingSummaries(postIds: string[], enabled: boolean) {
  const { user, status, isConfigured } = useAuth()
  const service = useRatingsService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  const ids = [...new Set(postIds)].sort()
  return useQuery({
    queryKey: ratingKeys.batch(userId, ids),
    queryFn: async ({ signal }) => {
      const summaries = await service.getSummaries({ postIds: ids })
      // A rating that was saved while this read was on its way makes the read out of date. It is
      // cancelled then, and must not overwrite the fresher per-post answers.
      if (!signal.aborted) {
        for (const summary of summaries) {
          queryClient.setQueryData(ratingKeys.summary(userId, summary.postId), summary)
        }
      }
      return summaries
    },
    enabled:
      enabled && isConfigured && status === 'authenticated' && userId !== null && ids.length > 0,
    staleTime: SUMMARY_FRESH_MS,
  })
}

/**
 * Gives or changes the signed-in member's rating. Whatever happens, the rated post's summary and the
 * pending list are read again, so the averages and the "waiting" list come from the database. Only
 * that one post is read again: the feed's batch is marked stale and read again the next time the
 * feed is shown, instead of every panel asking at once.
 */
export function useRatePost() {
  const { user } = useAuth()
  const service = useRatingsService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (input: { postId: string; scores: Scores }) => service.ratePost(input),
    onSettled: async (_data, _error, variables) => {
      await queryClient.cancelQueries({ queryKey: ratingKeys.batches(userId) })
      await queryClient.invalidateQueries({
        queryKey: ratingKeys.batches(userId),
        refetchType: 'none',
      })
      await queryClient.invalidateQueries({
        queryKey: ratingKeys.summary(userId, variables.postId),
      })
      await queryClient.invalidateQueries({ queryKey: ratingKeys.pending(userId) })
      await queryClient.invalidateQueries({ queryKey: homeKeys.all(userId) })
    },
  })
}

/** The Showing Off posts the member should rate next. Runs only when `enabled` says so. */
export function usePendingRatings(enabled: boolean) {
  const { user, status, isConfigured } = useAuth()
  const service = useRatingsService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: ratingKeys.pending(userId),
    queryFn: () => service.listPending({ limit: PENDING_LIMIT }),
    staleTime: CIRCLE_STALE_MS,
    enabled: enabled && isConfigured && status === 'authenticated' && userId !== null,
  })
}
