import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import type { GhostAction } from '../types'
import { useGhostService } from './ghost-service-context'

/** Query keys for the console, scoped by user id so nothing carries over between people. */
export const ghostKeys = {
  all: (userId: string | null) => ['ghost', userId] as const,
  members: (userId: string | null) => [...ghostKeys.all(userId), 'members'] as const,
  waiting: (userId: string | null) => [...ghostKeys.all(userId), 'waiting'] as const,
  posts: (userId: string | null) => [...ghostKeys.all(userId), 'posts'] as const,
}

/** The three reads share one rule: nothing runs unless the caller says it may (the Ghost). */
function useGhostQuery<T>(
  enabled: boolean,
  key: (userId: string | null) => readonly unknown[],
  read: (service: ReturnType<typeof useGhostService>) => Promise<T>,
) {
  const { user } = useAuth()
  const service = useGhostService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: key(userId),
    queryFn: () => read(service),
    enabled: enabled && userId !== null,
  })
}

export function useGhostMembers(enabled: boolean) {
  return useGhostQuery(enabled, ghostKeys.members, (s) => s.listMembers())
}

export function useGhostWaiting(enabled: boolean) {
  return useGhostQuery(enabled, ghostKeys.waiting, (s) => s.listWaiting())
}

export function useGhostPosts(enabled: boolean) {
  return useGhostQuery(enabled, ghostKeys.posts, (s) => s.listRecentPosts())
}

/**
 * Admit, remove and delete as one mutation, so the console has a single pending state and a
 * single error. Whatever happens, every list is read again.
 */
export function useGhostAction() {
  const { user } = useAuth()
  const service = useGhostService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: async (action: GhostAction) => {
      switch (action.type) {
        case 'admit':
          return service.admit(action.userId)
        case 'remove':
          return service.remove(action.userId)
        case 'delete-post':
          return service.deletePost(action.postId)
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ghostKeys.all(userId) }),
  })
}
