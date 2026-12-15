import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ForgotPasswordForm } from '@/features/auth/forms'
import { AppError } from '@/lib/errors'
import { FakeAuthService } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

const NEUTRAL_MESSAGE = 'If an account exists for that email, a reset link is on its way.'

async function setup(service = new FakeAuthService(null)) {
  const user = userEvent.setup()
  render(
    <TestProviders service={service} queryClient={new QueryClient()}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <ForgotPasswordForm />
      </MemoryRouter>
    </TestProviders>,
  )
  await act(async () => {}) // let INITIAL arrive
  return { user, service }
}

const email = () => screen.getByLabelText('Email')
const submit = () => screen.getByRole('button', { name: /send reset link|sending/i })

describe('ForgotPasswordForm', () => {
  it('asks for an email and nothing else', async () => {
    await setup()
    expect(screen.getByRole('heading', { level: 1, name: 'Forgot password?' })).toBeInTheDocument()
    expect(email()).toHaveAttribute('type', 'email')
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
  })

  it('shows the neutral message after a submit, and does not reveal anything else', async () => {
    const { user, service } = await setup()
    await user.type(email(), 'test.user@example.test')
    await user.click(submit())

    expect(await screen.findByText(NEUTRAL_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(service.requestPasswordReset).toHaveBeenCalledWith({
      email: 'test.user@example.test',
    })
  })

  it('shows the same neutral message when the request fails', async () => {
    const service = new FakeAuthService(null)
    service.requestPasswordReset.mockRejectedValueOnce(
      new AppError('network', { message: 'secret transport detail' }),
    )
    const { user } = await setup(service)
    await user.type(email(), 'nobody@example.test')
    await user.click(submit())

    expect(await screen.findByText(NEUTRAL_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByText('secret transport detail')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the same neutral message for an address with no account (no error reaches the form)', async () => {
    const service = new FakeAuthService(null)
    service.requestPasswordReset.mockRejectedValueOnce(
      new AppError('not_found', { message: 'User not found' }),
    )
    const { user } = await setup(service)
    await user.type(email(), 'unknown@example.test')
    await user.click(submit())
    expect(await screen.findByText(NEUTRAL_MESSAGE)).toBeInTheDocument()
    expect(screen.queryByText('User not found')).not.toBeInTheDocument()
  })

  it('trims and lower-cases the address before sending it', async () => {
    const { user, service } = await setup()
    await user.type(email(), '  Test.User@Example.TEST ')
    await user.click(submit())
    await waitFor(() => expect(service.requestPasswordReset).toHaveBeenCalledTimes(1))
    expect(service.requestPasswordReset).toHaveBeenCalledWith({
      email: 'test.user@example.test',
    })
  })

  it('checks the address format without calling the service', async () => {
    const { user, service } = await setup()
    await user.type(email(), 'not-an-email')
    await user.click(submit())
    expect(await screen.findByText('That email address doesn’t look right.')).toBeInTheDocument()
    expect(service.requestPasswordReset).not.toHaveBeenCalled()
  })

  it('ignores a second submit while the first is in flight', async () => {
    const service = new FakeAuthService(null)
    let release: () => void = () => {}
    service.requestPasswordReset.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        }),
    )
    const { user } = await setup(service)
    await user.type(email(), 'test.user@example.test')
    await user.click(submit())
    const pending = await screen.findByRole('button', { name: /sending/i })
    expect(pending).toBeDisabled()
    await user.click(pending)
    expect(service.requestPasswordReset).toHaveBeenCalledTimes(1)
    release()
    expect(await screen.findByText(NEUTRAL_MESSAGE)).toBeInTheDocument()
  })

  it('links back to sign in', async () => {
    await setup()
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login')
  })
})
