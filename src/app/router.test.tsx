import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { PageError } from '@/app/PageError'
import { routes } from '@/app/router'
import type { AccessService } from '@/features/access'
import type { AuthUser } from '@/features/auth'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

type RenderOptions = {
  /** Who is signed in. Defaults to a test user; pass null for a signed-out visitor. */
  user?: AuthUser | null
  isConfigured?: boolean
  routeTree?: RouteObject[]
  /** Defaults to one that says the person is a member. */
  accessService?: AccessService
  queryClient?: QueryClient
}

function renderAt(
  path: string,
  {
    user = TEST_USER,
    isConfigured = true,
    routeTree = routes,
    accessService = fakeAccessService(MEMBER),
    queryClient = new QueryClient(),
  }: RenderOptions = {},
) {
  const service = new FakeAuthService(user)
  const router = createMemoryRouter(routeTree, { initialEntries: [path] })
  render(
    <TestProviders
      service={service}
      queryClient={queryClient}
      isConfigured={isConfigured}
      accessService={accessService}
    >
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, service }
}

/** Adds a child to the route that carries the shell's page error boundary. */
function withPageChild(tree: RouteObject[], child: RouteObject): RouteObject[] {
  return tree.map((route) => {
    if (route.ErrorBoundary === PageError) {
      return { ...route, children: [...(route.children ?? []), child] } as RouteObject
    }
    return route.children ? { ...route, children: withPageChild(route.children, child) } : route
  })
}

const currentLinks = () =>
  screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('app shell routes', () => {
  it.each([
    ['/home', /^Good (morning|afternoon|evening)\.$/],
    ['/progress', 'Progress without the spreadsheet.'],
    ['/update', 'Leave a little evidence.'],
    ['/profile', 'Profile'],
  ])('%s renders its title and marks one active nav item per navigation', async (path, title) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    // Sidebar and pill footer each mark the current page once. (The header avatar also links to
    // Profile, and is marked the same way there.)
    for (const nav of screen.getAllByRole('navigation')) {
      const current = within(nav)
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
      expect(current).toHaveLength(1)
      expect(current[0]).toHaveAttribute('href', path)
    }
  })

  it('/ redirects to /home', async () => {
    const { router } = renderAt('/')
    await screen.findByRole('heading', { level: 1 })
    expect(router.state.location.pathname).toBe('/home')
  })

  it('/home shows today and a greeting, with a line of encouragement', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 9, 30))
    renderAt('/home')
    expect(await screen.findByText('Tuesday, 15 December')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Good morning.' })).toBeInTheDocument()
    expect(
      screen.getByText('A little progress beats another elaborate excuse.'),
    ).toBeInTheDocument()
  })

  it('treats Update as an ordinary navigation item, with no call-to-action in the page header', async () => {
    const { router } = renderAt('/home')
    await screen.findByRole('heading', { level: 1, name: /^Good / })
    expect(within(screen.getByRole('main')).queryByRole('link', { name: 'Update' })).toBeNull()
    const [sidebarNav, pillNav] = screen.getAllByRole('navigation')
    if (!sidebarNav || !pillNav) throw new Error('navigation missing')
    // The same four destinations, in the same order, on both surfaces.
    for (const nav of [sidebarNav, pillNav]) {
      expect(
        within(nav)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Home', 'Progress', 'Update', 'Profile'])
    }
    act(() => within(pillNav).getByRole('link', { name: 'Update' }).click())
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leave a little evidence.' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/update')
  })

  it('/home sets the check-in, the week and the leaderboard above the feed', async () => {
    renderAt('/home')
    await screen.findByRole('heading', { level: 1, name: /^Good / })
    await screen.findByRole('heading', { level: 2, name: 'From the circle' })
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(headings).toEqual([
      'Close the loop.',
      'This week',
      'This week so far',
      'From the circle',
    ])
  })

  it('/update is the composer, with Update, Showing Off and Metrics', async () => {
    renderAt('/update')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leave a little evidence.' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('tablist', { name: 'What to leave' })).toBeInTheDocument()
    for (const name of ['Update', 'Showing Off', 'Metrics']) {
      expect(screen.getByRole('tab', { name })).toBeInTheDocument()
    }
  })

  it('/home greets late-night visitors with the evening greeting', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 1, 30))
    renderAt('/home')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Good evening.' }),
    ).toBeInTheDocument()
  })

  it('/ghost renders the members and accounts console for an admin, inside the shell, as Members in the nav', async () => {
    renderAt('/ghost', { accessService: fakeAccessService(ADMIN) })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Members and accounts' }),
    ).toBeInTheDocument()
    for (const nav of screen.getAllByRole('navigation')) {
      expect(within(nav).queryByRole('link', { name: /ghost/i })).not.toBeInTheDocument()
      expect(within(nav).getByRole('link', { name: 'Members' })).toHaveAttribute(
        'aria-current',
        'page',
      )
    }
    expect(currentLinks().map((link) => link.getAttribute('href'))).toEqual(['/ghost', '/ghost'])
  })

  it('/ghost shows nothing to a member who is not an admin, and does not name the page', async () => {
    renderAt('/ghost')
    // The shell only renders once the access answer has arrived.
    await screen.findByRole('navigation', { name: 'Primary' })
    expect(screen.getByRole('main').textContent).toBe('')
    expect(within(screen.getByRole('main')).queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.queryByText(/ghost/i)).not.toBeInTheDocument()
    expect(document.title).toBe('The Mirror')
  })

  it('has the expected landmarks and a skip link to <main>', async () => {
    renderAt('/home')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('complementary')).toBeInTheDocument()
    expect(screen.getAllByRole('navigation').map((n) => n.getAttribute('aria-label'))).toEqual([
      'Primary',
      'Primary (mobile)',
    ])
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })

  it('moves focus to the new page heading on navigation, but not on first load', async () => {
    const { router } = renderAt('/home')
    await screen.findByRole('heading', { level: 1 })
    expect(document.body).toHaveFocus()
    await act(() => router.navigate('/update'))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leave a little evidence.' }),
    ).toHaveFocus()
  })

  it('keeps the document title in sync with the route', async () => {
    renderAt('/progress')
    await screen.findByRole('heading', { level: 1 })
    await waitFor(() => expect(document.title).toBe('Progress · The Mirror'))
  })
})

describe('public routes', () => {
  it.each([
    ['/login', 'Sign in', 'Register'],
    ['/register', 'Register', 'Sign in'],
  ])('%s renders the real form outside the shell', async (path, title, linkText) => {
    renderAt(path, { user: null })
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: new RegExp(linkText) })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  })

  it.each(['/login', '/register'])(
    '%s shows the not-configured card when Supabase is not configured',
    async (path) => {
      renderAt(path, { user: null, isConfigured: false })
      expect(
        await screen.findByRole('heading', { level: 1, name: /supabase isn.t configured/i }),
      ).toBeInTheDocument()
      expect(screen.getByText('VITE_SUPABASE_URL')).toBeInTheDocument()
      expect(screen.getByText('docs/environment-setup.md')).toBeInTheDocument()
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    },
  )

  it('sends a signed-in user away from /login and /register', async () => {
    const { router } = renderAt('/login')
    expect(await screen.findByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/home')
  })
})

describe('guarded routes', () => {
  it.each(['/home', '/progress', '/update', '/profile', '/ghost'])(
    'sends a signed-out visitor from %s to /login',
    async (path) => {
      const { router } = renderAt(path, { user: null })
      expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
      const { pathname, search } = router.state.location
      expect(pathname).toBe('/login')
      expect(search).toBe(path === '/home' ? '' : `?next=${encodeURIComponent(path)}`)
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    },
  )

  it('sends everything to the not-configured card when Supabase is not configured', async () => {
    const { router } = renderAt('/update', { user: null, isConfigured: false })
    expect(
      await screen.findByRole('heading', { level: 1, name: /supabase isn.t configured/i }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('returns to where the visitor was going after signing in', async () => {
    const { router, service } = renderAt('/update', { user: null })
    await screen.findByRole('heading', { level: 1, name: 'Sign in' })
    act(() => service.emit('SIGNED_IN', TEST_USER))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leave a little evidence.' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/update')
  })

  it('shows the display name, never the email, in the shell', async () => {
    renderAt('/home')
    await screen.findByRole('heading', { level: 1, name: /^Good / })
    expect(screen.getByRole('banner')).toHaveTextContent('TU')
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })

  it('signing out from the profile page clears the view and returns to /login', async () => {
    const { router } = renderAt('/profile')
    const button = await screen.findByRole('button', { name: 'Sign out' })
    act(() => button.click())
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?next=%2Fprofile')
  })
})

describe('offline banner', () => {
  const offline = () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
  }

  it('is not shown while online', async () => {
    renderAt('/home')
    await screen.findByRole('heading', { level: 1, name: /^Good / })
    expect(screen.queryByText(/You’re offline/)).not.toBeInTheDocument()
  })

  it('shows in the app shell, between the topbar and the page', async () => {
    offline()
    renderAt('/home')
    const banner = await screen.findByText(/You’re offline/)
    const topbar = screen.getByRole('banner')
    const main = screen.getByRole('main')
    expect(topbar.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(banner.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows on the sign-in pages', async () => {
    offline()
    renderAt('/login', { user: null })
    expect(await screen.findByText(/You’re offline/)).toBeInTheDocument()
  })
})

describe('page crashes', () => {
  it('keeps the shell and navigation when a page throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Boom = () => {
      throw new Error('secret internal detail')
    }
    renderAt('/boom', { routeTree: withPageChild(routes, { path: '/boom', Component: Boom }) })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('That page failed to load')
    expect(alert).not.toHaveTextContent('secret internal detail')
    expect(screen.getAllByRole('navigation')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
  })
})

describe('other routes', () => {
  it('renders not-found for an unknown path, outside the shell', async () => {
    renderAt('/nope/nothing')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nothing at this address' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/home')
  })

  it('renders the design preview in dev builds, signed in or not', async () => {
    renderAt('/design', { user: null, isConfigured: false })
    expect(await screen.findByRole('heading', { level: 1, name: 'The Mirror' })).toBeInTheDocument()
  })

  it('shows a generic error page when a route throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const root = routes[0]!
    const Boom = () => {
      throw new Error('secret internal detail')
    }
    renderAt('/boom', {
      routeTree: [
        { ...root, children: [...(root.children ?? []), { path: '/boom', Component: Boom }] },
      ] as RouteObject[],
    })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong')
    expect(alert).not.toHaveTextContent('secret internal detail')
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
  })
})

describe('access gate', () => {
  it('shows a non-member only the waiting page: no shell, no navigation, no group data', async () => {
    renderAt('/home', { accessService: fakeAccessService(NON_MEMBER) })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Waiting for approval' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.queryByText('Leaderboard')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })

  it.each(['/home', '/progress', '/update', '/profile', '/ghost'])(
    'holds a non-member back on %s, without redirecting',
    async (path) => {
      const { router } = renderAt(path, { accessService: fakeAccessService(NON_MEMBER) })
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Waiting for approval' }),
      ).toBeInTheDocument()
      expect(router.state.location.pathname).toBe(path)
    },
  )

  it('shows a member the shell and the home page', async () => {
    renderAt('/home', { accessService: fakeAccessService(MEMBER) })
    expect(await screen.findByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
    expect(screen.getAllByRole('navigation')).toHaveLength(2)
    expect(screen.queryByText('Waiting for approval')).not.toBeInTheDocument()
  })

  it('lets the Ghost (an admin, never a member) into the shell', async () => {
    renderAt('/home', { accessService: fakeAccessService(ADMIN) })
    expect(await screen.findByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
    expect(screen.getAllByRole('navigation')).toHaveLength(2)
  })

  it('shows a loading state, and none of the shell, while membership is unknown', async () => {
    const accessService = { getAccess: vi.fn(() => new Promise<never>(() => {})) }
    renderAt('/home', { accessService })
    await waitFor(() => expect(accessService.getAccess).toHaveBeenCalled())
    expect(screen.getByText('Loading…')).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('shows an error with a retry, and no shell, when membership cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const accessService = fakeAccessService(MEMBER, new Error('secret internal detail'))
    accessService.getAccess
      .mockRejectedValueOnce(new Error('secret internal detail'))
      .mockResolvedValue(MEMBER)
    renderAt('/home', {
      accessService,
      queryClient: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
    })
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong')
    expect(alert).not.toHaveTextContent('secret internal detail')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()
    act(() => screen.getByRole('button', { name: 'Try again' }).click())
    expect(await screen.findByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
  })

  it('lets a waiting person in after they press "Check again" once admitted', async () => {
    const accessService = fakeAccessService(NON_MEMBER)
    renderAt('/home', { accessService })
    await screen.findByRole('heading', { level: 1, name: 'Waiting for approval' })
    accessService.getAccess.mockResolvedValue(MEMBER)
    act(() => screen.getByRole('button', { name: 'Check again' }).click())
    expect(await screen.findByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
  })

  it('signing out from the waiting page returns to /login', async () => {
    const { router } = renderAt('/home', { accessService: fakeAccessService(NON_MEMBER) })
    const button = await screen.findByRole('button', { name: 'Sign out' })
    act(() => button.click())
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it('does not ask the database when Supabase is not configured', async () => {
    const accessService = fakeAccessService(MEMBER)
    renderAt('/home', { user: null, isConfigured: false, accessService })
    expect(
      await screen.findByRole('heading', { level: 1, name: /supabase isn.t configured/i }),
    ).toBeInTheDocument()
    expect(accessService.getAccess).not.toHaveBeenCalled()
  })

  it('does not ask the database for a signed-out visitor', async () => {
    const accessService = fakeAccessService(MEMBER)
    renderAt('/home', { user: null, accessService })
    await screen.findByRole('heading', { level: 1, name: 'Sign in' })
    expect(accessService.getAccess).not.toHaveBeenCalled()
  })

  it('does not throw a member out when a background refresh fails', async () => {
    const accessService = fakeAccessService(MEMBER)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderAt('/home', { accessService, queryClient })
    await screen.findByRole('heading', { level: 1, name: /^Good / })
    accessService.getAccess.mockRejectedValue(new Error('offline'))
    await act(() => queryClient.refetchQueries({ queryKey: ['access'] }))
    expect(screen.getByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the waiting page, not the shell, when a member’s next check says non-member', async () => {
    const accessService = fakeAccessService(MEMBER)
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { router } = renderAt('/home', { accessService, queryClient })
    await screen.findByRole('heading', { level: 1, name: /^Good / })
    expect(screen.getAllByRole('navigation')).toHaveLength(2)

    // The answer changes (the membership was ended); the next check picks it up.
    accessService.getAccess.mockResolvedValue(NON_MEMBER)
    await act(() => queryClient.refetchQueries({ queryKey: ['access'] }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Waiting for approval' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: /^Good / })).not.toBeInTheDocument()
    expect(screen.queryByText('Leaderboard')).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/home')
  })
})
