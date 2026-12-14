import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { SignOutButton } from '@/features/auth'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

async function setup(service = new FakeAuthService(TEST_USER)) {
  const queryClient = new QueryClient()
  render(
    <TestProviders service={service} queryClient={queryClient}>
      <SignOutButton />
    </TestProviders>,
  )
  await act(async () => {})
  return { service, queryClient, user: userEvent.setup() }
}

describe('SignOutButton', () => {
  it('signs out and clears cached data', async () => {
    const { service, queryClient, user } = await setup()
    queryClient.setQueryData(['private'], 'secret')
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(service.signOut).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(queryClient.getQueryData(['private'])).toBeUndefined())
  })

  it('shows a pending state and ignores repeat clicks', async () => {
    const service = new FakeAuthService(TEST_USER)
    service.signOut.mockImplementation(() => new Promise(() => {}))
    const { user } = await setup(service)
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const pending = await screen.findByRole('button', { name: /signing out/i })
    expect(pending).toBeDisabled()
    await user.click(pending)
    expect(service.signOut).toHaveBeenCalledTimes(1)
  })

  it('shows an error and recovers when sign-out fails', async () => {
    const service = new FakeAuthService(TEST_USER)
    service.signOut.mockRejectedValueOnce(new AppError('network'))
    const { user } = await setup(service)
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/reach the server/)
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
  })
})
