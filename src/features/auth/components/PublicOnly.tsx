import { Navigate, Outlet, useSearchParams } from 'react-router'
import { FullPageLoading } from '@/components/common/FullPageLoading'
import { safeNext } from '@/lib/safe-next'
import { useAuth } from '../hooks/use-auth'

/** Layout route for /login and /register: signed-in people are sent on to where they were going. */
export function PublicOnly() {
  const { status } = useAuth()
  const [params] = useSearchParams()

  if (status === 'loading') return <FullPageLoading />
  if (status === 'authenticated') return <Navigate to={safeNext(params.get('next'))} replace />
  return <Outlet />
}
