import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { checkinKeys } from '@/features/checkins'
import { feedKeys } from '@/features/feed'
import type { NewPoll, NewPost } from '../types'
import { useComposerService } from './composer-service-context'

/**
 * Posts one update or Showing Off post, then reads the feed again so the new post shows up. A
 * workout post also counts as a workout day, so this week's progress is read again too.
 */
export function useCreatePost() {
  const { user } = useAuth()
  const service = useComposerService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (post: NewPost) => service.createPost(post),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: feedKeys.all(userId) }),
        queryClient.invalidateQueries({ queryKey: checkinKeys.all(userId) }),
      ]),
  })
}

/** Makes a poll, then reads the feed again so it shows up. */
export function useCreatePoll() {
  const { user } = useAuth()
  const service = useComposerService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (poll: NewPoll) => service.createPoll(poll),
    onSettled: () => queryClient.invalidateQueries({ queryKey: feedKeys.all(userId) }),
  })
}
