import { QueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeReportHistoryService } from '@/test/fake-report-history-service'
import { TestProviders } from '@/test/TestProviders'
import type { OwnReportLine } from '../types'
import { ReportHistoryServiceContext } from './report-history-service-context'
import { useOwnPastWeeks } from './use-own-past-weeks'

// Fake numbers only.
const LINES: OwnReportLine[] = [
  {
    weekStart: '2026-11-30',
    sleepDays: 3,
    workoutDays: 3,
    stepsDays: 3,
    targetsHit: 2,
    streak: 3,
  },
  {
    weekStart: '2026-12-07',
    sleepDays: 7,
    workoutDays: 3,
    stepsDays: 1,
    targetsHit: 2,
    streak: 0,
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
  it('asks only for the caller’s own lines and lists the newest week first', async () => {
    const service = fakeReportHistoryService({ weeks: LINES })
    const { result } = renderHook(() => useOwnPastWeeks(), { wrapper: wrapperFor(service) })
    await waitFor(() => expect(result.current.isPending).toBe(false))
    expect(service.listOwnWeeks).toHaveBeenCalledWith(52)
    expect(result.current.weeks.map((week) => [week.weekStart, week.range, week.streak])).toEqual([
      ['2026-12-07', '7 to 13 Dec', 0],
      ['2026-11-30', '30 Nov to 6 Dec', 3],
    ])
  })

  it('reports a failed read without throwing, so a caller can go without the reports', async () => {
    const service = fakeReportHistoryService({ weeks: LINES })
    service.listOwnWeeks.mockRejectedValueOnce(new AppError('network'))
    const { result } = renderHook(() => useOwnPastWeeks(), { wrapper: wrapperFor(service) })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.weeks).toEqual([])
  })
})
