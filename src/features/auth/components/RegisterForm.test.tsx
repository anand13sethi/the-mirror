import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { RegisterForm } from '@/features/auth/forms'
import { AppError } from '@/lib/errors'
import { FakeAuthService } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

async function setup(url = '/register', service = new FakeAuthService(null)) {
  const user = userEvent.setup()
  render(
    <TestProviders service={service} queryClient={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <RegisterForm />
      </MemoryRouter>
    </TestProviders>,
  )
  await act(async () => {})
  return { user, service }
}

const name = () => screen.getByLabelText('Display name')
const email = () => screen.getByLabelText('Email')
const password = () => screen.getByLabelText('Password')
const confirm = () => screen.getByLabelText('Confirm password')
const submit = () => screen.getByRole('button', { name: /^create account$|creating account/i })

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(name(), '  Test User ')
  await user.type(email(), ' Test.User@Example.TEST')
  await user.type(password(), 'correct horse')
  await user.type(confirm(), 'correct horse')
}

describe('RegisterForm', () => {
  it('renders labelled fields with autocomplete hints', async () => {
    await setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Register' })).toBeInTheDocument()
    expect(name()).toHaveAttribute('autocomplete', 'name')
    expect(email()).toHaveAttribute('autocomplete', 'email')
    expect(password()).toHaveAttribute('autocomplete', 'new-password')
    expect(confirm()).toHaveAttribute('autocomplete', 'new-password')
  })

  it('validates every field', async () => {
    const { user, service } = await setup()
    await user.type(name(), 'A')
    await user.type(email(), 'not-an-email')
    await user.type(password(), 'short')
    await user.type(confirm(), 'different')
    await user.click(submit())
    expect(await screen.findByText('Use at least 2 characters.')).toBeInTheDocument()
    expect(screen.getByText('That email address doesn’t look right.')).toBeInTheDocument()
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    expect(screen.getByText('The passwords don’t match.')).toBeInTheDocument()
    expect(service.signUp).not.toHaveBeenCalled()
  })

  it('rejects an over-long display name and a password over 72 bytes', async () => {
    const { user, service } = await setup()
    await user.type(name(), 'x'.repeat(41))
    await user.type(email(), 'test.user@example.test')
    // 37 two-byte characters: 37 characters, 74 bytes.
    const long = 'é'.repeat(37)
    await user.type(password(), long)
    await user.type(confirm(), long)
    await user.click(submit())
    expect(await screen.findByText('Use at most 40 characters.')).toBeInTheDocument()
    expect(screen.getByText(/too long/)).toBeInTheDocument()
    // The hint counts bytes too, so it agrees with the error instead of saying "That will do.".
    expect(screen.getByText('2 bytes over the 72-byte limit.')).toBeInTheDocument()
    expect(screen.queryByText('That will do.')).not.toBeInTheDocument()
    expect(service.signUp).not.toHaveBeenCalled()
  })

  it('updates the password hint as the user types', async () => {
    const { user } = await setup()
    expect(screen.getByText('At least 8 characters.')).toBeInTheDocument()
    await user.type(password(), 'abc')
    expect(screen.getByText('5 more to go.')).toBeInTheDocument()
    await user.type(password(), 'defgh')
    expect(screen.getByText('That will do.')).toBeInTheDocument()
    expect(password()).toHaveAccessibleDescription('That will do.')
  })

  it('submits normalised values, never the confirmation field', async () => {
    const { user, service } = await setup()
    await fillValid(user)
    await user.click(submit())
    await waitFor(() => expect(service.signUp).toHaveBeenCalledTimes(1))
    expect(service.signUp).toHaveBeenCalledWith({
      displayName: 'Test User',
      email: 'test.user@example.test',
      password: 'correct horse',
    })
  })

  it('replaces the form with a check-your-email message when confirmation is required', async () => {
    const { user } = await setup()
    await fillValid(user)
    await user.click(submit())
    expect(await screen.findByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible()
    expect(
      screen.getByText(/If that address can receive mail, a confirmation link is on its way/),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login')
  })

  it('leaves navigation to PublicOnly when sign-up signs the user straight in', async () => {
    const service = new FakeAuthService(null)
    service.signUp.mockResolvedValueOnce({ status: 'signed_in' })
    const { user } = await setup('/register', service)
    await fillValid(user)
    await user.click(submit())
    await waitFor(() => expect(service.signUp).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('Check your email')).not.toBeInTheDocument()
  })

  it('shows a pending state and prevents a double submit', async () => {
    const service = new FakeAuthService(null)
    let release: () => void = () => {}
    service.signUp.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ status: 'confirmation_required' })
        }),
    )
    const { user } = await setup('/register', service)
    await fillValid(user)
    await user.click(submit())
    const pending = await screen.findByRole('button', { name: /creating account/i })
    expect(pending).toBeDisabled()
    await user.click(pending)
    await user.type(confirm(), '{Enter}')
    expect(service.signUp).toHaveBeenCalledTimes(1)
    release()
    expect(await screen.findByText('Check your email')).toBeInTheDocument()
  })

  it('shows the service error in an alert', async () => {
    const service = new FakeAuthService(null)
    service.signUp.mockRejectedValueOnce(new AppError('rate_limited'))
    const { user } = await setup('/register', service)
    await fillValid(user)
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('Slow down a little.')
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
  })

  it('preserves next on the sign-in link', async () => {
    await setup('/register?next=%2Fprogress')
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute(
      'href',
      '/login?next=%2Fprogress',
    )
  })
})
