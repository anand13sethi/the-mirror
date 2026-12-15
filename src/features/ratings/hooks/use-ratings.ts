import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { PENDING_LIMIT } from '../labels'
import type { Scores } from '../types'
import { useRatingsService } from './ratings-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const ratingKeys = {
  all: (userId: string | null) => ['ratings', userId] as const,
  summary: (userId: string | null, postId: string) =>
    [...ratingKeys.all(userId), 'summary', postId] as const,
  pending: (userId: string | null) => [...ratingKeys.all(userId), 'pending'] as const,
}

/**
 * One Showing Off post's ratings. Runs only once someone is signed in and Supabase is configured.
 * The Ghost and members read it; the database decides, and a refused read shows a safe message.
 */
export function useRatingSummary(postId: string) {
  const { user, status, isConfigured } = useAuth()
  const service = useRatingsService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: ratingKeys.summary(userId, postId),
    queryFn: () => service.getSummary({ postId }),
    enabled: isConfigured && status === 'authenticated' && userId !== null,
  })
}

/**
 * Gives or changes the signed-in member's rating. Whatever happens, the summaries and the pending
 * list are read again, so the averages and the "waiting" list come from the database.
 */
export function useRatePost() {
  const { user } = useAuth()
  const service = useRatingsService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (input: { postId: string; scores: Scores }) => service.ratePost(input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ratingKeys.all(userId) }),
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
    enabled: enabled && isConfigured && status === 'authenticated' && userId !== null,
  })
}
