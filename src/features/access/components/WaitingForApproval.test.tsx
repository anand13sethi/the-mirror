import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'
import { RequireAccess } from './RequireAccess'

function renderGate(accessService: ReturnType<typeof fakeAccessService>) {
  const router = createMemoryRouter(
    [{ element: <RequireAccess />, children: [{ path: '/home', element: <p>Group page</p> }] }],
    { initialEntries: ['/home'] },
  )
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient()}
      accessService={accessService}
    >
      <RouterProvider router={router} />
    </TestProviders>,
  )
}

afterEach(() => {
  vi.useRealTimers()
})

describe('WaitingForApproval', () => {
  it('tells the person which name their friends will see and what to do', async () => {
    renderGate(fakeAccessService(NON_MEMBER))
    expect(await screen.findByRole('heading', { name: 'Waiting for approval' })).toBeVisible()
    expect(
      screen.getByText(
        `Your friends will see you as ${TEST_USER.displayName}. Ask a member to propose you.`,
      ),
    ).toBeVisible()
    expect(screen.getByText(/add The Mirror to your Home Screen/)).toBeVisible()
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })

  it('checks again about every minute and lets the person in once admitted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const accessService = fakeAccessService(NON_MEMBER)
    renderGate(accessService)
    await screen.findByRole('heading', { name: 'Waiting for approval' })
    const calls = accessService.getAccess.mock.calls.length

    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(accessService.getAccess.mock.calls.length).toBe(calls)

    accessService.getAccess.mockResolvedValue(MEMBER)
    await act(() => vi.advanceTimersByTimeAsync(31_000))
    await waitFor(() => expect(screen.getByText('Group page')).toBeVisible())
    expect(accessService.getAccess.mock.calls.length).toBeGreaterThan(calls)
  })

  it('does not keep asking once the person is in', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const accessService = fakeAccessService(MEMBER)
    renderGate(accessService)
    await screen.findByText('Group page')
    const calls = accessService.getAccess.mock.calls.length
    await act(() => vi.advanceTimersByTimeAsync(180_000))
    expect(accessService.getAccess.mock.calls.length).toBe(calls)
  })
})
