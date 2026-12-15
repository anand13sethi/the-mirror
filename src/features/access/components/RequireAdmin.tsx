import { Outlet } from 'react-router'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { toAppError } from '@/lib/errors'
import { useAccess } from '../hooks/use-access'

/**
 * Placeholder admin check for the Ghost's pages. Admins get the page; anyone else gets nothing
 * (not even a "forbidden" message, so the page's existence is not confirmed). The role comes from
 * the database through `is_admin()`. Row level security is still the real boundary.
 */
export function RequireAdmin() {
  const access = useAccess()
  if (access.data) return access.data.isAdmin ? <Outlet /> : null
  if (access.isError) {
    return <ErrorState as="h1" message={toAppError(access.error).message} />
  }
  return <LoadingState />
}
