import { redirect, type RouteObject } from 'react-router'
import { RootLayout } from '@/app/RootLayout'
import { RouteError } from '@/app/RouteError'
import { LoadingState } from '@/components/common/LoadingState'
import { AppShell } from '@/components/layout/AppShell'
import { AuthLayout } from '@/components/layout/AuthLayout'
import type { RouteHandle } from '@/components/layout/use-route-title'

const title = (value: string): { handle: RouteHandle } => ({ handle: { title: value } })

/**
 * The route tree. Pages are lazy-loaded modules in `src/routes/` that export `Component`.
 * `AuthLayout` and `AppShell` are pathless-style layout routes so the auth PR can wrap each of
 * them in a guard (PublicOnly / RequireAuth) without restructuring.
 */
export const routes: RouteObject[] = [
  {
    Component: RootLayout,
    ErrorBoundary: RouteError,
    HydrateFallback: () => (
      <div className="grid min-h-dvh place-items-center p-6">
        <LoadingState className="w-full max-w-sm" />
      </div>
    ),
    children: [
      // The loader always redirects; `element: null` silences React Router's dev-only
      // "route has no element" warning.
      { path: '/', loader: () => redirect('/home'), element: null },
      {
        Component: AuthLayout,
        children: [
          { path: '/login', lazy: () => import('@/routes/login'), ...title('Sign in') },
          { path: '/register', lazy: () => import('@/routes/register'), ...title('Register') },
        ],
      },
      {
        Component: AppShell,
        children: [
          { path: '/home', lazy: () => import('@/routes/home'), ...title('Home') },
          { path: '/progress', lazy: () => import('@/routes/progress'), ...title('Progress') },
          { path: '/group', lazy: () => import('@/routes/group'), ...title('Group') },
          { path: '/profile', lazy: () => import('@/routes/profile'), ...title('Profile') },
          { path: '/ghost', lazy: () => import('@/routes/ghost'), ...title('The Ghost') },
        ],
      },
      // Dev-only design preview; the condition is a build-time constant so it is tree-shaken.
      ...(import.meta.env.DEV
        ? [{ path: '/design', lazy: () => import('@/routes/design'), ...title('Design') }]
        : []),
      { path: '*', lazy: () => import('@/routes/not-found'), ...title('Not found') },
    ],
  },
]
