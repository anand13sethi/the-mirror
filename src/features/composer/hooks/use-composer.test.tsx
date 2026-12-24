import { QueryClient } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { checkinKeys } from '@/features/checkins'
import { feedKeys } from '@/features/feed'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'
import { useCreatePost } from './use-composer'

describe('useCreatePost', () => {
  it('reads the feed and this week’s check-ins again, since a workout post counts as a workout day', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const keys: unknown[] = []
    const invalidate = queryClient.invalidateQueries.bind(queryClient)
    queryClient.invalidateQueries = (filters) => {
      keys.push(filters?.queryKey)
      return invalidate(filters)
    }
    const wrapper = ({ children }: { children: ReactNode }) => (
      <TestProviders service={new FakeAuthService(TEST_USER)} queryClient={queryClient}>
        {children}
      </TestProviders>
    )
    const { result } = renderHook(() => useCreatePost(), { wrapper })
    // The signed-in user arrives on the next tick, as in the app.
    await act(async () => {
      await Promise.resolve()
    })

    await act(() =>
      result.current.mutateAsync({
        kind: 'update',
        authorId: TEST_USER.id,
        updateCategory: 'workout',
        body: 'Legs.',
        photo: null,
      }),
    )
    expect(keys).toEqual([feedKeys.all(TEST_USER.id), checkinKeys.all(TEST_USER.id)])
  })
})
