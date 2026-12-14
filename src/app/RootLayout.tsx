import { useEffect } from 'react'
import { Outlet } from 'react-router'
import { useRouteTitle } from '@/components/layout/use-route-title'

/** Root route element: keeps the document title in sync with the route's `handle.title`. */
export function RootLayout() {
  const title = useRouteTitle()
  useEffect(() => {
    document.title = title ? `${title} · The Mirror` : 'The Mirror'
  }, [title])
  return <Outlet />
}
