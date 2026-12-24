import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeWeeklyReportService } from '@/test/fake-weekly-report-service'
import { TestProviders } from '@/test/TestProviders'
import type { ComponentProps } from 'react'
import type { LatestReport, LiveMember, ReportMember } from '../types'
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

function live(
  displayName: string,
  counts: [sleep: number, workout: number, steps: number],
  targetsHit: number,
  score: number,
): LiveMember {
  return {
    userId: `u-${displayName.toLowerCase()}`,
    displayName,
    sleepDays: counts[0],
    workoutDays: counts[1],
    stepsDays: counts[2],
    targetsHit,
    score,
  }
}

// Bob and Cara are level on targets, so Cara's higher score puts her first, even though Bob comes
// first alphabetically. Dan and Eli are level on both, so they share a rank.
const LIVE: LiveMember[] = [
  live('Dan', [1, 0, 0], 0, 10),
  live('Bob', [3, 3, 1], 1, 50),
  live('Alice', [7, 3, 3], 3, 100),
  live('Cara', [4, 3, 1], 1, 60),
  live('Eli', [1, 0, 0], 0, 10),
]

function renderCard(
  options: {
    report?: LatestReport | null
    live?: LiveMember[]
    isConfigured?: boolean
    access?: typeof MEMBER
    latest?: () => Promise<LatestReport | null>
  } & ComponentProps<typeof LeaderboardCard> = {},
) {
  const { report = REPORT, isConfigured = true, access = MEMBER, ...rest } = options
  const service = fakeWeeklyReportService({ report, live: options.live })
  if (options.latest) service.latestReport.mockImplementation(options.latest)
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      weeklyReportService={service}
    >
      <LeaderboardCard
        reportRequested={rest.reportRequested}
        onReportHandled={rest.onReportHandled}
      />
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

  it('shows the week so far, and no last week, when nothing is published yet', async () => {
    const service = renderCard({ report: null, live: LIVE })
    expect(await screen.findByText(/No weekly report yet\./)).toBeInTheDocument()
    expect(screen.getByText(/published on Sunday at 11:55 PM IST/)).toBeInTheDocument()
    expect(service.latestReport).toHaveBeenCalledTimes(1)
    // The week so far is still shown, and there is no last week to switch to.
    expect(screen.getByRole('heading', { level: 2, name: 'This week so far' })).toBeInTheDocument()
    expect(await screen.findByText('Alice')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Last week' })).not.toBeInTheDocument()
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

  it('is titled as last week’s standings, with when the next ones come', async () => {
    renderCard()
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: "Last week's standings · next on Sunday",
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Last week' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })
})

describe('LeaderboardCard, this week so far', () => {
  async function openLive(options: Parameters<typeof renderCard>[0] = {}) {
    const service = renderCard({ live: LIVE, ...options })
    await userEvent.click(await screen.findByRole('button', { name: 'This week so far' }))
    return service
  }

  it('switches to the week so far, ranked by targets and then by score', async () => {
    await openLive()
    expect(screen.getByRole('heading', { level: 2, name: 'This week so far' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'This week so far' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const rows = await screen.findAllByRole('listitem')
    const names = rows.map(
      (row) => /Rank \d+: (Alice|Bob|Cara|Dan|Eli)/.exec(row.textContent ?? '')?.[1],
    )
    expect(names).toEqual(['Alice', 'Cara', 'Bob', 'Dan', 'Eli'])
    const ranks = rows.map((row) => /^\d+/.exec(row.textContent ?? '')?.[0])
    expect(ranks).toEqual(['1', '2', '3', '4', '4'])
  })

  it('shows sleep, workout and steps so far against their targets, and nothing about the body', async () => {
    await openLive()
    expect(await screen.findByText('Sleep 7/7 · Workout 3/3 · Steps 3/3')).toBeInTheDocument()
    expect(screen.getByText('Sleep 4/7 · Workout 3/3 · Steps 1/3')).toBeInTheDocument()
    expect(screen.getByText(/Not final until Sunday at 11:55 PM/)).toBeInTheDocument()
    expect(screen.getByText('3 of 3 targets hit')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\bkg\b|body fat|waist|weight|@/i)
  })

  it('marks the signed-in person', async () => {
    await openLive({
      live: [
        live('Alice', [1, 0, 0], 0, 5),
        { ...LIVE[0]!, userId: TEST_USER.id, displayName: 'Me' },
      ],
    })
    expect(await screen.findByText('· you')).toBeInTheDocument()
  })

  it('goes back to last week', async () => {
    await openLive()
    await userEvent.click(screen.getByRole('button', { name: 'Last week' }))
    expect(
      screen.getByRole('heading', { level: 2, name: "Last week's standings · next on Sunday" }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'The week in full' })).toBeInTheDocument()
  })

  it('says so when there is nobody yet', async () => {
    await openLive({ live: [] })
    expect(await screen.findByText('No members yet.')).toBeInTheDocument()
  })

  it('shows a safe error, with a retry, when the live standings cannot be read', async () => {
    const service = renderCard({ live: LIVE })
    service.liveStandings.mockRejectedValueOnce(new Error('secret detail from the server'))
    await userEvent.click(await screen.findByRole('button', { name: 'This week so far' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(document.body.textContent).not.toMatch(/secret/)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Alice')).toBeInTheDocument()
  })

  it('reads the live standings once for a member', async () => {
    const member = renderCard({ live: LIVE })
    await screen.findByRole('button', { name: 'This week so far' })
    await waitFor(() => expect(member.liveStandings).toHaveBeenCalledTimes(1))
  })

  it('does not read the live standings for someone outside the group', async () => {
    const service = renderCard({ access: NON_MEMBER, live: LIVE })
    await screen.findByText(/The weekly report is published each Sunday/)
    expect(service.liveStandings).not.toHaveBeenCalled()
  })
})

describe('LeaderboardCard, from a link', () => {
  it('opens the week in full for a link, and says it was handled', async () => {
    const onReportHandled = vi.fn()
    renderCard({ reportRequested: true, onReportHandled })
    expect(await screen.findByRole('dialog', { name: 'The week in full' })).toBeInTheDocument()
    await waitFor(() => expect(onReportHandled).toHaveBeenCalled())
  })

  it('does nothing harmful for a link when no report is published, and says it was handled', async () => {
    const onReportHandled = vi.fn()
    renderCard({ report: null, reportRequested: true, onReportHandled })
    await waitFor(() => expect(onReportHandled).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not open when there is no link', async () => {
    renderCard()
    await screen.findByText(/^Alice/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
