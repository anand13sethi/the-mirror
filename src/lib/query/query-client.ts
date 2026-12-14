import { QueryClient } from '@tanstack/react-query'
import { toAppError, type AppErrorCode } from '@/lib/errors'

/**
 * Data-layer conventions (TanStack Query):
 *
 * - Components never call Supabase. A feature service (`src/features/<name>/services`) wraps each
 *   call, throws an `AppError` on failure, and hooks (`useQuery`/`useMutation`) call the service.
 * - Query keys come from one factory per feature, from general to specific, so invalidating a
 *   prefix invalidates everything under it:
 *
 *     export const groupKeys = {
 *       all: ['groups'] as const,
 *       list: () => [...groupKeys.all, 'list'] as const,
 *       detail: (id: string) => [...groupKeys.all, 'detail', id] as const,
 *     }
 *
 *   Never write key arrays inline in a component or hook.
 */

const STALE_TIME_MS = 30_000
const MAX_RETRIES = 1

// Retrying these cannot change the answer, so fail straight away.
const NON_RETRYABLE: ReadonlySet<AppErrorCode> = new Set([
  'auth',
  'forbidden',
  'not_found',
  'validation',
  'rate_limited',
  'unconfigured',
])

/** Retry once, and only for failures that might be temporary (network, 5xx, unknown). */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES) return false
  const { code, status } = toAppError(error)
  if (NON_RETRYABLE.has(code)) return false
  return !(status !== undefined && status >= 400 && status < 500)
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        retry: shouldRetry,
        refetchOnWindowFocus: true,
      },
    },
  })
}
