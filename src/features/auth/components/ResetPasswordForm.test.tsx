import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ResetPasswordForm } from '@/features/auth/forms'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

const VALID_PASSWORD = 'a fresh password'

/** Renders the page at /reset-password, with a /home route so navigation is observable. */
function Where() {
  const { pathname } = useLocation()
  return <p data-testid="location">{pathname}</p>
}

async function setup(service: FakeAuthService) {
  const user = userEvent.setup()
  render(
    <TestProviders service={service} queryClient={new QueryClient()}>
      <MemoryRouter initialEntries={['/reset-password']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordForm />} />
          <Route path="/home" element={<p>Home page</p>} />
          <Route path="/forgot-password" element={<p>Request page</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </TestProviders>,
  )
  await act(async () => {}) // let INITIAL arrive
  return { user, service }
}

const newPassword = () => screen.getByLabelText('New password')
const confirm = () => screen.getByLabelText('Confirm password')
const submit = () => screen.getByRole('button', { name: /save new password|saving/i })

describe('ResetPasswordForm with no recovery session', () => {
  it('says the link has expired or is invalid, and links to a new request', async () => {
    await setup(new FakeAuthService(null))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Link expired or invalid' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  })

  it('shows nothing but a loading state while the session is still being read', () => {
    const service = new FakeAuthService(TEST_USER, false)
    render(
      <TestProviders service={service} queryClient={new QueryClient()}>
        <MemoryRouter initialEntries={['/reset-password']}>
          <ResetPasswordForm />
        </MemoryRouter>
      </TestProviders>,
    )
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByText('Link expired or invalid')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  })
})

describe('ResetPasswordForm with a recovery session', () => {
  it('shows the new password form with the same password rules as sign-up', async () => {
    const { user } = await setup(new FakeAuthService(TEST_USER))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Set a new password' }),
    ).toBeInTheDocument()
    expect(newPassword()).toHaveAttribute('type', 'password')
    expect(newPassword()).toHaveAttribute('autocomplete', 'new-password')
    expect(confirm()).toHaveAttribute('autocomplete', 'new-password')

    await user.type(newPassword(), 'short')
    expect(screen.getByText('3 more to go.')).toBeInTheDocument()
    await user.click(submit())
    expect(await screen.findByText('Use at least 8 characters.')).toBeInTheDocument()
  })

  it('shows an error and does not update when the confirmation does not match', async () => {
    const service = new FakeAuthService(TEST_USER)
    const { user } = await setup(service)
    await user.type(await screen.findByLabelText('New password'), VALID_PASSWORD)
    await user.type(confirm(), 'something else entirely')
    await user.click(submit())

    expect(await screen.findByText('The passwords don’t match.')).toBeInTheDocument()
    expect(confirm()).toHaveAttribute('aria-invalid', 'true')
    expect(service.updatePassword).not.toHaveBeenCalled()
  })

  it('updates the password, shows success, and then navigates to /home', async () => {
    const service = new FakeAuthService(TEST_USER)
    const { user } = await setup(service)
    await user.type(await screen.findByLabelText('New password'), VALID_PASSWORD)
    await user.type(confirm(), VALID_PASSWORD)
    await user.click(submit())

    expect(await screen.findByText('Password updated')).toBeInTheDocument()
    expect(service.updatePassword).toHaveBeenCalledExactlyOnceWith({ password: VALID_PASSWORD })
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/home'), {
      timeout: 3000,
    })
    expect(await screen.findByText('Home page')).toBeInTheDocument()
  })

  it('shows the service error copy, never raw error text', async () => {
    const service = new FakeAuthService(TEST_USER)
    service.updatePassword.mockRejectedValueOnce(
      new AppError('auth', { message: 'That reset link has expired. Request a new one.' }),
    )
    const { user } = await setup(service)
    await user.type(await screen.findByLabelText('New password'), VALID_PASSWORD)
    await user.type(confirm(), VALID_PASSWORD)
    await user.click(submit())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('That reset link has expired. Request a new one.')
    expect(screen.queryByText('Password updated')).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/reset-password')
  })

  it('shows a generic message for an unexpected failure, without the raw text', async () => {
    const service = new FakeAuthService(TEST_USER)
    service.updatePassword.mockRejectedValueOnce(new Error('relation "secret_table" leaked'))
    const { user } = await setup(service)
    await user.type(await screen.findByLabelText('New password'), VALID_PASSWORD)
    await user.type(confirm(), VALID_PASSWORD)
    await user.click(submit())

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(alert).not.toHaveTextContent('secret_table')
  })
})
