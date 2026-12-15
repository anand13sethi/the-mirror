import { QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeReportHistoryService } from '@/test/fake-report-history-service'
import { TestProviders } from '@/test/TestProviders'
import type { LatestReport, ReportMember } from '../types'
import { ReportHistoryServiceContext } from './report-history-service-context'
import { useOwnPastWeeks } from './use-own-past-weeks'

// Fake people and numbers only.
const member = (userId: string, targetsHit: number, streak: number): ReportMember => ({
  userId,
  displayName: userId === TEST_USER.id ? 'Me' : 'Other',
  sleepDays: 5,
  workoutDays: 3,
  stepsDays: 1,
  targetsHit,
  score: 67,
  streak,
})

const REPORTS: LatestReport[] = [
  {
    weekStart: '2026-12-07',
    publishedAt: '2026-12-13T17:30:00Z',
    members: [member('u-other', 3, 4), member(TEST_USER.id, 2, 2)],
  },
  {
    weekStart: '2026-11-30',
    publishedAt: '2026-12-06T17:30:00Z',
    members: [member('u-other', 3, 4)],
  },
]

function wrapperFor(service: ReturnType<typeof fakeReportHistoryService>) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={queryClient}
        accessService={fakeAccessService(MEMBER)}
      >
        <ReportHistoryServiceContext value={service}>{children}</ReportHistoryServiceContext>
      </TestProviders>
    )
  }
}

describe('useOwnPastWeeks', () => {
  it('returns only the signed-in member’s own line for each published week', async () => {
    const service = fakeReportHistoryService({ reports: REPORTS })
    const { result } = renderHook(() => useOwnPastWeeks(), { wrapper: wrapperFor(service) })
    await waitFor(() => expect(result.current.isPending).toBe(false))
    expect(service.listReports).toHaveBeenCalledWith(52)
    expect(result.current.weeks).toEqual([
      { weekStart: '2026-12-07', range: '7 to 13 Dec', targetsHit: 2, streak: 2 },
    ])
    expect(JSON.stringify(result.current.weeks)).not.toContain('Other')
  })

  it('reports a failed read without throwing, so a caller can go without the reports', async () => {
    const service = fakeReportHistoryService({ reports: REPORTS })
    service.listReports.mockRejectedValueOnce(new AppError('network'))
    const { result } = renderHook(() => useOwnPastWeeks(), { wrapper: wrapperFor(service) })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.weeks).toEqual([])
  })
})
