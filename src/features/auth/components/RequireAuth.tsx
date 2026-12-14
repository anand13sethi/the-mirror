import { Navigate, Outlet, useLocation } from 'react-router'
import { FullPageLoading } from '@/components/common/FullPageLoading'
import { authPath } from '@/lib/safe-next'
import { useAuth } from '../hooks/use-auth'

/**
 * Layout route: only signed-in people get past. While the session is still being worked out it
 * shows a loading page, so there is no flash of protected content and no premature redirect.
 * This is a convenience, not security: the database's row level security is the real boundary.
 */
export function RequireAuth() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullPageLoading />
  if (status === 'unauthenticated') {
    return <Navigate to={authPath('/login', location.pathname + location.search)} replace />
  }
  return <Outlet />
}
