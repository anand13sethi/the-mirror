import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { PERSIST_MAX_AGE_MS } from '@/lib/query/persist'
import type { Access } from '../types'
import { useAccessService } from './access-service-context'

/** Query keys for this feature, from general to specific. */
export const accessKeys = {
  all: ['access'] as const,
  me: (userId: string | null) => [...accessKeys.all, 'me', userId] as const,
}

// Someone who is in stays in for a long while, so do not ask again on every focus. Someone still
// waiting may be admitted at any moment, so their answer goes stale quickly and the next focus or
// "Check again" press asks the database again.
const ALLOWED_STALE_TIME_MS = 5 * 60_000
const WAITING_STALE_TIME_MS = 10_000
// While the waiting screen is open it asks again about once a minute (not in a hidden tab).
const WAITING_REFETCH_INTERVAL_MS = 60_000

/** Whether a known answer lets the person into the group's pages. The Ghost may enter too. */
export function canEnter(access: Access): boolean {
  return access.isMember || access.isAdmin
}

/**
 * The signed-in person's access, read once from the database and cached per user. It does not run
 * until someone is signed in and Supabase is configured. The auth provider clears the cache on
 * sign-out and when the user changes, so an answer never carries over between people.
 */
export function useAccess() {
  const { user, status, isConfigured } = useAuth()
  const service = useAccessService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: accessKeys.me(userId),
    queryFn: () => service.getAccess(),
    enabled: isConfigured && status === 'authenticated' && userId !== null,
    // Kept for as long as the device keeps it (see persist.ts).
    gcTime: PERSIST_MAX_AGE_MS,
    staleTime: (query) =>
      query.state.data && canEnter(query.state.data)
        ? ALLOWED_STALE_TIME_MS
        : WAITING_STALE_TIME_MS,
    refetchInterval: (query) =>
      query.state.data && !canEnter(query.state.data) ? WAITING_REFETCH_INTERVAL_MS : false,
  })
}

/**
 * Whether the group's data may be asked for, and in what role: the one place that answers "can this
 * person see the group". `allowed` is a convenience that avoids requests the database would refuse;
 * row level security is the real boundary. `role` is undefined until the database has answered.
 */
export function useGroupAccess() {
  const { status, isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  return {
    isConfigured,
    access,
    role,
    allowed,
    isAdmin: role?.isAdmin === true,
    isMember: role?.isMember === true,
  }
}
