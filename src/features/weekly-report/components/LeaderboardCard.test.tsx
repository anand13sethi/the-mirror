import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeWeeklyReportService } from '@/test/fake-weekly-report-service'
import { TestProviders } from '@/test/TestProviders'
import type { LatestReport, ReportMember } from '../types'
import { LeaderboardCard } from './LeaderboardCard'

function member(
  displayName: string,
  fields: Pick<ReportMember, 'targetsHit' | 'streak'> & Partial<ReportMember>,
): ReportMember {
  return {
    userId: `u-${displayName.toLowerCase()}`,
    displayName,
    sleepDays: 0,
    workoutDays: 0,
    stepsDays: 0,
    score: 0,
    ...fields,
  }
}

// Fake people and fake numbers. Eli and Bob are level on targets; Eli's longer streak puts Eli first,
// even though Bob comes first alphabetically. Cara and Fay are level on both, so they share a rank.
const REPORT: LatestReport = {
  weekStart: '2026-11-02',
  publishedAt: '2026-11-08T17:30:00Z',
  members: [
    member('Cara', { targetsHit: 1, streak: 0 }),
    member('Bob', { targetsHit: 2, streak: 1 }),
    member('Alice', { targetsHit: 3, streak: 3 }),
    member('Eli', { targetsHit: 2, streak: 4 }),
    member('Fay', { targetsHit: 1, streak: 0 }),
  ],
}

function renderCard(
  options: {
    report?: LatestReport | null
    isConfigured?: boolean
    access?: typeof MEMBER
    latest?: () => Promise<LatestReport | null>
  } = {},
) {
  const { report = REPORT, isConfigured = true, access = MEMBER } = options
  const service = fakeWeeklyReportService({ report })
  if (options.latest) service.latestReport.mockImplementation(options.latest)
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      weeklyReportService={service}
    >
      <LeaderboardCard />
    </TestProviders>,
  )
  return service
}

describe('LeaderboardCard', () => {
  it('ranks by targets hit, then by streak, and shows names in that order', async () => {
    renderCard()
    const rows = await screen.findAllByRole('listitem')
    const names = rows.map((row) => /Rank \d+: ([A-Za-z]+)/.exec(row.textContent ?? '')?.[1])
    expect(names).toEqual(['Alice', 'Eli', 'Bob', 'Cara', 'Fay'])
  })

  it('gives people level on targets and streak the same rank', async () => {
    renderCard()
    const list = await screen.findByRole('list')
    const rows = within(list).getAllByRole('listitem')
    // Each row starts with its rank, so the leading digits of the row are the rank.
    const ranks = rows.map((row) => /^\d+/.exec(row.textContent ?? '')?.[0])
    expect(ranks).toEqual(['1', '2', '3', '4', '4'])
  })

  it('shows the targets hit and the streak for each person, readable by a screen reader', async () => {
    renderCard()
    expect(await screen.findByText('3 of 3 targets hit')).toBeInTheDocument()
    expect(screen.getByText('3-week streak')).toBeInTheDocument() // Alice
    expect(screen.getByText('4-week streak')).toBeInTheDocument() // Eli
    expect(screen.getByText('1-week streak')).toBeInTheDocument() // Bob
    // Cara and Fay have no streak, so the line is left out rather than shown as zero.
    expect(screen.getAllByText(/streak$/)).toHaveLength(3)
  })

  it('says it ranks consistency, not body metrics, and shows no body numbers', async () => {
    renderCard()
    await screen.findByText(/^Alice/)
    expect(screen.getByText('Ranked by consistency, not body metrics.')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\bkg\b|body fat|waist|weight/i)
  })

  it('names the week it is about, and never shows an email', async () => {
    renderCard()
    await screen.findByText(/^Alice/)
    expect(screen.getByText(/2 Nov to 8 Nov/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/@|example\.test|email/i)
  })

  it('shows the empty state, and no ranking, when nothing is published yet', async () => {
    const service = renderCard({ report: null })
    expect(await screen.findByText(/No report yet\./)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Leaderboard' })).toBeInTheDocument()
    expect(service.latestReport).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('shows the same empty state, and calls nothing, when Supabase is not configured', () => {
    const service = renderCard({ isConfigured: false })
    expect(screen.getByText(/The weekly report is published each Sunday/)).toBeInTheDocument()
    expect(service.latestReport).not.toHaveBeenCalled()
  })

  it('shows the placeholder, and calls nothing, for a signed-in person who is not a member', async () => {
    const service = renderCard({ access: NON_MEMBER })
    expect(
      await screen.findByText(/The weekly report is published each Sunday/),
    ).toBeInTheDocument()
    expect(service.latestReport).not.toHaveBeenCalled()
  })

  it('shows a safe error with a retry, never the server text', async () => {
    let attempts = 0
    const service = renderCard({
      latest: () => {
        attempts += 1
        return attempts === 1
          ? Promise.reject(new Error('secret detail from the server'))
          : Promise.resolve(REPORT)
      },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    )
    expect(document.body.textContent).not.toMatch(/secret/)

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/^Alice/)).toBeInTheDocument()
    expect(service.latestReport).toHaveBeenCalledTimes(2)
  })

  it('shows the network copy for a connection failure', async () => {
    renderCard({
      latest: () => Promise.reject(new AppError('network', { cause: 'failed to fetch' })),
    })
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/reach the server/i))
  })
})
