import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { feedKeys } from '@/features/feed'
import type { NewPost } from '../types'
import { useComposerService } from './composer-service-context'

/** Posts one update or Showing Off post, then reads the feed again so the new post shows up. */
export function useCreatePost() {
  const { user } = useAuth()
  const service = useComposerService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (post: NewPost) => service.createPost(post),
    onSettled: () => queryClient.invalidateQueries({ queryKey: feedKeys.all(userId) }),
  })
}
