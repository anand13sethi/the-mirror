import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { LoginForm } from '@/features/auth/forms'
import { AppError } from '@/lib/errors'
import { FakeAuthService } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

async function setup(url = '/login', service = new FakeAuthService(null)) {
  const user = userEvent.setup()
  render(
    <TestProviders service={service} queryClient={new QueryClient()}>
      <MemoryRouter initialEntries={[url]}>
        <LoginForm />
      </MemoryRouter>
    </TestProviders>,
  )
  await act(async () => {}) // let INITIAL arrive
  return { user, service }
}

const email = () => screen.getByLabelText('Email')
const password = () => screen.getByLabelText('Password')
const submit = () => screen.getByRole('button', { name: /^sign in$|signing in/i })

describe('LoginForm', () => {
  it('renders labelled fields with sensible input attributes', async () => {
    await setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(email()).toHaveAttribute('type', 'email')
    expect(email()).toHaveAttribute('autocomplete', 'email')
    expect(email()).toHaveAttribute('inputmode', 'email')
    expect(password()).toHaveAttribute('type', 'password')
    expect(password()).toHaveAttribute('autocomplete', 'current-password')
  })

  it('shows validation messages and does not call the service', async () => {
    const { user, service } = await setup()
    await user.click(submit())
    expect(await screen.findByText('That email address doesn’t look right.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(email()).toHaveAttribute('aria-invalid', 'true')
    expect(email()).toHaveAccessibleDescription('That email address doesn’t look right.')
    expect(service.signIn).not.toHaveBeenCalled()
  })

  it('submits a trimmed, lower-cased email and an untouched password', async () => {
    const { user, service } = await setup()
    await user.type(email(), '  Test.User@Example.TEST ')
    await user.type(password(), '  spaces matter  ')
    await user.click(submit())
    await waitFor(() => expect(service.signIn).toHaveBeenCalledTimes(1))
    expect(service.signIn).toHaveBeenCalledWith({
      email: 'test.user@example.test',
      password: '  spaces matter  ',
    })
  })

  it('shows a pending state and ignores a second submit while the request is in flight', async () => {
    const service = new FakeAuthService(null)
    let release: () => void = () => {}
    service.signIn.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    const { user } = await setup('/login', service)
    await user.type(email(), 'test.user@example.test')
    await user.type(password(), 'a password')
    await user.click(submit())

    const pending = await screen.findByRole('button', { name: /signing in/i })
    expect(pending).toBeDisabled()
    await user.type(password(), '{Enter}')
    await user.click(pending)
    expect(service.signIn).toHaveBeenCalledTimes(1)

    release()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled())
  })

  it('shows the service error in an alert and lets the user try again', async () => {
    const service = new FakeAuthService(null)
    service.signIn.mockRejectedValueOnce(new AppError('auth', { message: 'Nope. Try again.' }))
    const { user } = await setup('/login', service)
    await user.type(email(), 'test.user@example.test')
    await user.type(password(), 'wrong')
    await user.click(submit())
    expect(await screen.findByRole('alert')).toHaveTextContent('Nope. Try again.')

    await user.click(submit())
    await waitFor(() => expect(service.signIn).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('never shows raw error text', async () => {
    const service = new FakeAuthService(null)
    service.signIn.mockRejectedValueOnce(new Error('relation "secret_table" does not exist'))
    const { user } = await setup('/login', service)
    await user.type(email(), 'test.user@example.test')
    await user.type(password(), 'x')
    await user.click(submit())
    const alert = await screen.findByRole('alert')
    expect(alert).not.toHaveTextContent('secret_table')
    expect(alert.textContent).not.toBe('')
  })

  it('links to the forgot-password page', async () => {
    await setup('/login?next=%2Fgroup')
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
  })

  it('preserves next on the register link', async () => {
    await setup('/login?next=%2Fgroup')
    expect(screen.getByRole('link', { name: /register/i })).toHaveAttribute(
      'href',
      '/register?next=%2Fgroup',
    )
  })

  it('does not carry an unsafe next', async () => {
    await setup('/login?next=%2F%2Fevil.example')
    expect(screen.getByRole('link', { name: /register/i })).toHaveAttribute('href', '/register')
  })

  it('shows the verified notice only for ?verified=1', async () => {
    await setup('/login?verified=1')
    expect(
      screen.getByText('If you confirmed your email on another device, sign in here.'),
    ).toBeInTheDocument()
  })

  it('does not show the verified notice without the flag', async () => {
    await setup('/login')
    expect(screen.queryByText(/another device/)).not.toBeInTheDocument()
  })
})
