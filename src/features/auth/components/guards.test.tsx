import { QueryClient } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { PublicOnly, RequireAuth } from '@/features/auth'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

let currentRouter: ReturnType<typeof createMemoryRouter>

function renderAt(path: string, service: FakeAuthService) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>root</p> },
      {
        Component: RequireAuth,
        children: [
          { path: '/home', element: <h1>Home page</h1> },
          { path: '/progress', element: <h1>Progress page</h1> },
          { path: '/ghost', element: <h1>Ghost page</h1> },
        ],
      },
      {
        Component: PublicOnly,
        children: [
          { path: '/login', element: <h1>Login page</h1> },
          { path: '/register', element: <h1>Register page</h1> },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(
    <TestProviders service={service} queryClient={new QueryClient()}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  currentRouter = router
}

const where = () => currentRouter.state.location.pathname + currentRouter.state.location.search

describe('RequireAuth', () => {
  it('shows a loading state, without redirecting, until the session is known', async () => {
    const service = new FakeAuthService(TEST_USER, false)
    renderAt('/progress', service)
    expect(await screen.findByRole('status')).toBeInTheDocument()
    expect(where()).toBe('/progress')
    expect(screen.queryByRole('heading', { name: 'Progress page' })).not.toBeInTheDocument()
    act(() => service.emit('INITIAL', TEST_USER))
    expect(await screen.findByRole('heading', { name: 'Progress page' })).toBeInTheDocument()
    expect(where()).toBe('/progress')
  })

  it('sends a signed-out visitor to /login and remembers where they were going', async () => {
    renderAt('/progress?tab=scores', new FakeAuthService(null))
    expect(await screen.findByRole('heading', { name: 'Login page' })).toBeInTheDocument()
    expect(where()).toBe('/login?next=%2Fprogress%3Ftab%3Dscores')
  })

  it('does not add next for /home', async () => {
    renderAt('/home', new FakeAuthService(null))
    await screen.findByRole('heading', { name: 'Login page' })
    expect(where()).toBe('/login')
  })

  it('lets a signed-in user through', async () => {
    renderAt('/ghost', new FakeAuthService(TEST_USER))
    expect(await screen.findByRole('heading', { name: 'Ghost page' })).toBeInTheDocument()
    expect(where()).toBe('/ghost')
  })

  it('redirects to /login when the session ends', async () => {
    const service = new FakeAuthService(TEST_USER)
    renderAt('/progress', service)
    await screen.findByRole('heading', { name: 'Progress page' })
    act(() => service.emit('SIGNED_OUT', null))
    expect(await screen.findByRole('heading', { name: 'Login page' })).toBeInTheDocument()
    expect(where()).toBe('/login?next=%2Fprogress')
  })
})

describe('PublicOnly', () => {
  it('shows a loading state, without redirecting, until the session is known', async () => {
    const service = new FakeAuthService(null, false)
    renderAt('/login', service)
    expect(await screen.findByRole('status')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Login page' })).not.toBeInTheDocument()
    act(() => service.emit('INITIAL', null))
    expect(await screen.findByRole('heading', { name: 'Login page' })).toBeInTheDocument()
  })

  it('shows the sign-in page to a signed-out visitor', async () => {
    renderAt('/register', new FakeAuthService(null))
    expect(await screen.findByRole('heading', { name: 'Register page' })).toBeInTheDocument()
  })

  it('sends a signed-in user to /home', async () => {
    renderAt('/login', new FakeAuthService(TEST_USER))
    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument()
    expect(where()).toBe('/home')
  })

  it('sends a signed-in user to a safe next', async () => {
    renderAt('/login?next=%2Fprogress%3Ftab%3Dscores', new FakeAuthService(TEST_USER))
    expect(await screen.findByRole('heading', { name: 'Progress page' })).toBeInTheDocument()
    expect(where()).toBe('/progress?tab=scores')
  })

  it.each([
    '//evil.example',
    'https://evil.example',
    '/%2f%2fevil.example',
    '/login',
    '/\\evil.example',
  ])('ignores an unsafe next (%s)', async (next) => {
    renderAt(`/login?next=${encodeURIComponent(next)}`, new FakeAuthService(TEST_USER))
    expect(await screen.findByRole('heading', { name: 'Home page' })).toBeInTheDocument()
    expect(where()).toBe('/home')
  })

  it('moves on as soon as sign-in succeeds', async () => {
    const service = new FakeAuthService(null)
    renderAt('/login?next=%2Fprogress', service)
    await screen.findByRole('heading', { name: 'Login page' })
    act(() => service.emit('SIGNED_IN', TEST_USER))
    expect(await screen.findByRole('heading', { name: 'Progress page' })).toBeInTheDocument()
  })
})
