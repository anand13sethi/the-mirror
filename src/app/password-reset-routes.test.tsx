import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { routes } from '@/app/router'
import type { AuthUser } from '@/features/auth'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

// The real route tree, rendered at a password-reset URL. Kept in its own file so the shared
// router tests stay as they were.
type RenderOptions = { user?: AuthUser | null; isConfigured?: boolean; recovery?: boolean }

function renderAt(
  path: string,
  { user, isConfigured = true, recovery = false }: RenderOptions = {},
) {
  // Signed in as the test user unless a test passes null for a signed-out visitor.
  const service = new FakeAuthService(user === undefined ? TEST_USER : user, true, recovery)
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <TestProviders service={service} queryClient={new QueryClient()} isConfigured={isConfigured}>
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router }
}

describe('password reset routes', () => {
  it('/reset-password with a recovery session shows the form and does not bounce to /home', async () => {
    // The code exchange leaves the person signed in. PublicOnly would redirect them to /home
    // here, so this checks the reset route sits outside it.
    const { router } = renderAt('/reset-password', { user: TEST_USER, recovery: true })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Set a new password' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/reset-password')
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('/reset-password for someone simply signed in points them to the Forgot password email', async () => {
    renderAt('/reset-password', { user: TEST_USER })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Use the reset email' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  })

  it('/reset-password with no session says the link is invalid', async () => {
    const { router } = renderAt('/reset-password', { user: null })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Link expired or invalid' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/reset-password')
  })

  it.each(['/reset-password', '/forgot-password'])(
    '%s shows the not-configured card when Supabase is not configured',
    async (path) => {
      renderAt(path, { user: null, isConfigured: false })
      expect(
        await screen.findByRole('heading', { level: 1, name: /supabase isn.t configured/i }),
      ).toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    },
  )

  it('/forgot-password renders the request form for a signed-out visitor', async () => {
    const { router } = renderAt('/forgot-password', { user: null })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Forgot password?' }),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/forgot-password')
  })

  it('/forgot-password sends a signed-in person on to /home, like the other sign-in pages', async () => {
    const { router } = renderAt('/forgot-password', { user: TEST_USER })
    expect(await screen.findByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/home')
  })

  it('the sign-in page links to the forgot-password page', async () => {
    renderAt('/login', { user: null })
    expect(await screen.findByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
  })
})
