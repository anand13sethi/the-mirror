import { act, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter, type NonIndexRouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { routes } from '@/app/router'

// The test environment has no Supabase config. Flip this to render the configured placeholders.
const supabase = vi.hoisted(() => ({ configured: false }))
vi.mock('@/config/env', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/config/env')>()),
  get isSupabaseConfigured() {
    return supabase.configured
  },
}))

function renderAt(path: string, routeTree = routes) {
  const router = createMemoryRouter(routeTree, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

const crumb = (page: string) => screen.getByText(`Your corner of the internet / ${page}`)
const currentLinks = () =>
  screen.getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')

afterEach(() => {
  supabase.configured = false
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('app shell routes', () => {
  it.each([
    ['/home', /^Good (morning|afternoon|evening)\.$/, 'Home'],
    ['/progress', 'My Progress', 'Progress'],
    ['/group', 'Your Group', 'Group'],
    ['/profile', 'Profile', 'Profile'],
  ])('%s renders its title, breadcrumb and active nav item', async (path, title, page) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(crumb(page)).toBeInTheDocument()
    // Sidebar and bottom nav both mark the current page.
    const current = currentLinks()
    expect(current).toHaveLength(2)
    current.forEach((link) => expect(link).toHaveAttribute('href', path))
  })

  it('/ redirects to /home', async () => {
    const router = renderAt('/')
    await screen.findByRole('heading', { level: 1 })
    expect(router.state.location.pathname).toBe('/home')
  })

  it('/home shows today and a greeting', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 9, 30))
    renderAt('/home')
    expect(await screen.findByText('Tuesday, 15 December · Your group')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Good morning.' })).toBeInTheDocument()
  })

  it('/home greets late-night visitors with the evening greeting', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 15, 1, 30))
    renderAt('/home')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Good evening.' }),
    ).toBeInTheDocument()
  })

  it('/ghost renders the notice inside the shell, but is in no nav', async () => {
    renderAt('/ghost')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Ghost' })).toBeInTheDocument()
    expect(crumb('The Ghost')).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('No privileged actions are implemented')
    for (const nav of screen.getAllByRole('navigation')) {
      expect(within(nav).queryByRole('link', { name: /ghost/i })).not.toBeInTheDocument()
    }
    expect(currentLinks()).toHaveLength(0)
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
    const router = renderAt('/home')
    await screen.findByRole('heading', { level: 1 })
    expect(document.body).toHaveFocus()
    await act(() => router.navigate('/group'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Your Group' })).toHaveFocus()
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
  ])('%s renders outside the shell', async (path, title, linkText) => {
    supabase.configured = true
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: new RegExp(linkText) })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it.each(['/login', '/register'])(
    '%s shows the not-configured card when Supabase is not configured',
    async (path) => {
      renderAt(path)
      expect(
        await screen.findByRole('heading', { level: 1, name: /supabase isn.t configured/i }),
      ).toBeInTheDocument()
      expect(screen.getByText('VITE_SUPABASE_URL')).toBeInTheDocument()
      expect(screen.getByText('docs/environment-setup.md')).toBeInTheDocument()
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    },
  )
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

  it('renders the design preview in dev builds', async () => {
    renderAt('/design')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Mirror' })).toBeInTheDocument()
  })

  it('shows a generic error page when a route throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const root = routes[0] as NonIndexRouteObject
    const Boom = () => {
      throw new Error('secret internal detail')
    }
    renderAt('/boom', [
      { ...root, children: [...(root.children ?? []), { path: '/boom', Component: Boom }] },
    ])
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong')
    expect(alert).not.toHaveTextContent('secret internal detail')
    expect(screen.getByRole('button', { name: 'Reload page' })).toBeInTheDocument()
  })
})
