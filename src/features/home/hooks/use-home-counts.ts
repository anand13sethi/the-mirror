import { useQuery } from '@tanstack/react-query'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { useHomeService } from './home-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const homeKeys = {
  all: (userId: string | null) => ['home', userId] as const,
  counts: (userId: string | null) => [...homeKeys.all(userId), 'counts'] as const,
}

/**
 * The numbers Home shows (people at the door, open votes, posts to rate, unread notifications),
 * read once for everything on the page that needs one. The full lists load only when a sheet
 * opens. Nothing is read for anyone who may not enter the group, or without a backend. Anything
 * that changes a count (a vote, a rating, a read) invalidates `homeKeys.all`.
 */
export function useHomeCounts() {
  const { user, status, isConfigured } = useAuth()
  const access = useAccess()
  const service = useHomeService()
  const userId = user?.id ?? null
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  return useQuery({
    queryKey: homeKeys.counts(userId),
    queryFn: () => service.counts(),
    enabled: allowed && userId !== null,
  })
}
