import { QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeHomeService } from '@/test/fake-home-service'
import { TestProviders } from '@/test/TestProviders'
import { useHomeCounts } from './use-home-counts'

function renderCounts(access = MEMBER, isConfigured = true) {
  const home = fakeHomeService({
    waiting: 1,
    openVotes: 2,
    pendingRatings: 3,
    unreadNotifications: 4,
  })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={queryClient}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      homeService={home}
    >
      {children}
    </TestProviders>
  )
  return { home, ...renderHook(() => useHomeCounts(), { wrapper }) }
}

describe('useHomeCounts', () => {
  it('reads the four numbers for a member', async () => {
    const { result, home } = renderCounts()
    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(result.current.data).toEqual({
      waiting: 1,
      openVotes: 2,
      pendingRatings: 3,
      unreadNotifications: 4,
    })
    expect(home.counts).toHaveBeenCalledTimes(1)
  })

  it('reads them for the Ghost too', async () => {
    const { result } = renderCounts(ADMIN)
    await waitFor(() => expect(result.current.data).toBeDefined())
  })

  it('asks for nothing for someone outside the group', async () => {
    const { result, home } = renderCounts(NON_MEMBER)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(result.current.data).toBeUndefined()
    expect(home.counts).not.toHaveBeenCalled()
  })

  it('asks for nothing without a backend', async () => {
    const { home } = renderCounts(MEMBER, false)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(home.counts).not.toHaveBeenCalled()
  })
})
