import { redirect, type RouteObject } from 'react-router'
import { RootLayout } from '@/app/RootLayout'
import { RouteError } from '@/app/RouteError'
import { PageError } from '@/app/PageError'
import { FullPageLoading } from '@/components/common/FullPageLoading'
import { AppShell } from '@/components/layout/AppShell'
import { AuthLayout } from '@/components/layout/AuthLayout'
import type { RouteHandle } from '@/components/layout/use-route-title'
import { PublicOnly, RequireAuth } from '@/features/auth'

const title = (value: string): { handle: RouteHandle } => ({ handle: { title: value } })

/**
 * The route tree. Pages are lazy-loaded modules in `src/routes/` that export `Component`.
 * `PublicOnly` wraps the sign-in pages and `RequireAuth` wraps the app shell (both are layout
 * routes without a path). /design (dev), the `/` redirect and the 404 are not guarded.
 */
export const routes: RouteObject[] = [
  {
    Component: RootLayout,
    ErrorBoundary: RouteError,
    HydrateFallback: FullPageLoading,
    children: [
      // The loader always redirects; `element: null` silences React Router's dev-only
      // "route has no element" warning.
      { path: '/', loader: () => redirect('/home'), element: null },
      {
        // Signed-in people are sent on to where they were going.
        Component: PublicOnly,
        children: [
          {
            Component: AuthLayout,
            children: [
              { path: '/login', lazy: () => import('@/routes/login'), ...title('Sign in') },
              {
                path: '/register',
                lazy: () => import('@/routes/register'),
                ...title('Register'),
              },
            ],
          },
        ],
      },
      {
        // Everything inside the shell needs a signed-in user (RequireAuth is a convenience; row
        // level security is the real boundary).
        Component: RequireAuth,
        children: [
          {
            Component: AppShell,
            children: [
              {
                // A page crash renders inside the shell, so the navigation stays usable.
                ErrorBoundary: PageError,
                children: [
                  { path: '/home', lazy: () => import('@/routes/home'), ...title('Home') },
                  {
                    path: '/progress',
                    lazy: () => import('@/routes/progress'),
                    ...title('Progress'),
                  },
                  { path: '/group', lazy: () => import('@/routes/group'), ...title('Group') },
                  { path: '/profile', lazy: () => import('@/routes/profile'), ...title('Profile') },
                  { path: '/ghost', lazy: () => import('@/routes/ghost'), ...title('The Ghost') },
                ],
              },
            ],
          },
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
