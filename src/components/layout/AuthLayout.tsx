import { Outlet } from 'react-router'
import { CenteredPage } from '@/components/layout/CenteredPage'

/** Layout route for the public pages (/login, /register). `PublicOnly` wraps it in the route tree. */
export function AuthLayout() {
  return (
    <CenteredPage>
      <Outlet />
    </CenteredPage>
  )
}
