import { Outlet } from 'react-router'
import { CenteredPage } from '@/components/layout/CenteredPage'

/** Layout route for the public pages (/login, /register). A future PublicOnly guard wraps this. */
export function AuthLayout() {
  return (
    <CenteredPage>
      <Outlet />
    </CenteredPage>
  )
}
