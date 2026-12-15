import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeReportHistoryService } from '@/test/fake-report-history-service'
import { TestProviders } from '@/test/TestProviders'
import { ReportHistoryServiceContext } from '../hooks/report-history-service-context'
import type { LatestReport, ReportMember } from '../types'
import { PastWeeksCard } from './PastWeeksCard'

// Fake people and numbers only.
const OTHER: ReportMember = {
  userId: 'u-other',
  displayName: 'Other',
  sleepDays: 7,
  workoutDays: 3,
  stepsDays: 3,
  targetsHit: 3,
  score: 100,
  streak: 4,
}
const OWN: ReportMember = {
  userId: TEST_USER.id,
  displayName: 'Me',
  sleepDays: 5,
  workoutDays: 3,
  stepsDays: 1,
  targetsHit: 2,
  score: 67,
  streak: 2,
}

const REPORTS: LatestReport[] = [
  { weekStart: '2026-12-07', publishedAt: '2026-12-13T17:30:00Z', members: [OTHER, OWN] },
]

function renderCard(service = fakeReportHistoryService({ reports: REPORTS })) {
  const utils = render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={fakeAccessService(MEMBER)}
    >
      <ReportHistoryServiceContext value={service}>
        <PastWeeksCard />
      </ReportHistoryServiceContext>
    </TestProviders>,
  )
  return { service, ...utils }
}

describe('PastWeeksCard', () => {
  it('shows the member’s own targets and streak for the week', async () => {
    const { service } = renderCard()
    const past = await screen.findByRole('region', { name: 'Past weeks' })
    expect(service.listReports).toHaveBeenCalledWith(52)
    expect(within(past).getByRole('rowheader', { name: '7 to 13 Dec' })).toBeInTheDocument()
    expect(within(past).getByText('2 of 3')).toBeInTheDocument()
    expect(within(past).getByText('2 weeks')).toBeInTheDocument()
    expect(past).not.toHaveTextContent('Other')
  })

  it('shows a loading state while the reports are read', async () => {
    const service = fakeReportHistoryService()
    service.listReports.mockReturnValueOnce(new Promise(() => {}))
    renderCard(service)
    expect(await screen.findByText('Loading past weeks…')).toBeInTheDocument()
  })

  it('shows a safe message with a retry when the reports cannot be read', async () => {
    const service = fakeReportHistoryService({ reports: REPORTS })
    service.listReports.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderCard(service)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('region', { name: 'Past weeks' })).toBeInTheDocument()
    expect(service.listReports).toHaveBeenCalledTimes(2)
  })

  it('says so when no report is published yet', async () => {
    renderCard(fakeReportHistoryService({ reports: [] }))
    expect(
      await screen.findByText('No reports yet. The first one lands on Sunday at 11 PM IST.'),
    ).toBeInTheDocument()
  })

  it('shows the empty message when no published week has a line for the member', async () => {
    renderCard(
      fakeReportHistoryService({
        reports: [
          { weekStart: '2026-12-07', publishedAt: '2026-12-13T17:30:00Z', members: [OTHER] },
        ],
      }),
    )
    expect(
      await screen.findByText('No reports yet. The first one lands on Sunday at 11 PM IST.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Past weeks' })).not.toBeInTheDocument()
  })
})
