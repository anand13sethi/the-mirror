import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeWeeklyReportService } from '@/test/fake-weekly-report-service'
import { TestProviders } from '@/test/TestProviders'
import type { BodyChange, LatestReport, ReportMember } from '../types'
import { WeeklySummaryCard } from './WeeklySummaryCard'

const WEEK = '2026-11-02'

// Fake people, fake numbers. Alice met every target; Bob has no body row yet (so nothing logged).
const ALICE: ReportMember = {
  userId: 'u-alice',
  displayName: 'Alice',
  sleepDays: 7,
  workoutDays: 3,
  stepsDays: 3,
  targetsHit: 3,
  score: 100,
  streak: 3,
}
const BOB: ReportMember = {
  userId: 'u-bob',
  displayName: 'Bob',
  sleepDays: 0,
  workoutDays: 5,
  stepsDays: 1,
  targetsHit: 1,
  score: 36,
  streak: 0,
}

const REPORT: LatestReport = {
  weekStart: WEEK,
  publishedAt: '2026-11-08T17:30:00Z',
  members: [BOB, ALICE],
}

const ALICE_BODY: BodyChange = {
  userId: 'u-alice',
  displayName: 'Alice',
  weightWeeklyKg: -0.5,
  waistWeeklyCm: null,
  bodyFatWeeklyPct: null,
  weightOverallKg: -1,
  waistOverallCm: null,
  bodyFatOverallPct: -0.5,
}

type Options = {
  report?: LatestReport | null
  body?: BodyChange[]
  isConfigured?: boolean
  access?: typeof MEMBER
  bodyError?: Error
}

function renderCard({
  report = REPORT,
  body = [ALICE_BODY],
  isConfigured = true,
  access = MEMBER,
  bodyError,
}: Options = {}) {
  const service = fakeWeeklyReportService({ report, body })
  if (bodyError) service.bodyChanges.mockRejectedValue(bodyError)
  const { container } = render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      weeklyReportService={service}
    >
      <WeeklySummaryCard className="md:row-span-2" />
    </TestProviders>,
  )
  return { service, container }
}

/** The list item for one member, found by the name in its heading. */
async function memberRow(name: string) {
  const heading = await screen.findByRole('heading', { level: 3, name })
  const row = heading.closest('li')
  if (!row) throw new Error(`no row for ${name}`)
  return row
}

describe('WeeklySummaryCard', () => {
  it('shows each member with the streak, the score, and the three day counts against their targets', async () => {
    renderCard()
    const alice = await memberRow('Alice')
    expect(within(alice).getByText('3 weeks')).toBeInTheDocument()
    expect(within(alice).getByText('100%')).toBeInTheDocument()
    expect(within(alice).getByText('Sleep 7 days (target 7)')).toBeInTheDocument()
    expect(within(alice).getByText('Workout 3 days (target 3)')).toBeInTheDocument()
    expect(within(alice).getByText('Steps 3 days (target 3)')).toBeInTheDocument()

    const bob = await memberRow('Bob')
    expect(within(bob).getByText('No streak yet')).toBeInTheDocument()
    expect(within(bob).getByText('36%')).toBeInTheDocument()
    expect(within(bob).getByText('Sleep 0 days (target 7)')).toBeInTheDocument()
    // Five workout days are shown as five, above the target of three; the count is never capped.
    expect(within(bob).getByText('Workout 5 days (target 3)')).toBeInTheDocument()
    expect(within(bob).queryByText(/Workout 3 days/)).not.toBeInTheDocument()
    // A count of one reads in the singular.
    expect(within(bob).getByText('Steps 1 day (target 3)')).toBeInTheDocument()
  })

  it('shows the body change for the week and since joining, with the sign and the unit', async () => {
    renderCard()
    const alice = await memberRow('Alice')
    const table = await within(alice).findByRole('table')
    expect(within(table).getByText('-0.5 kg')).toBeInTheDocument()
    expect(within(table).getByText('-1.0 kg')).toBeInTheDocument()
    expect(within(table).getByText('-0.5%')).toBeInTheDocument()
  })

  it('shows "not logged" for a blank body reading, and never scores it as a miss', async () => {
    renderCard()
    const alice = await memberRow('Alice')
    const table = await within(alice).findByRole('table')
    // Waist is blank for both columns, and body fat is blank for the week.
    expect(within(table).getAllByText('not logged')).toHaveLength(3)
    // Bob has no body row at all, so every reading he has is not logged.
    const bob = await memberRow('Bob')
    const bobTable = await within(bob).findByRole('table')
    expect(within(bobTable).getAllByText('not logged')).toHaveLength(6)
    // The body data never changes the day counts or the score.
    expect(within(bob).getByText('36%')).toBeInTheDocument()
  })

  it('reads the body changes for the report week, and only once a report is on screen', async () => {
    const { service } = renderCard()
    await memberRow('Alice')
    expect(service.bodyChanges).toHaveBeenCalledWith(WEEK)
  })

  it('shows the week the report covers, and no email anywhere', async () => {
    const { container } = renderCard()
    await memberRow('Alice')
    expect(screen.getByText(/2 Nov to 8 Nov/)).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/@|example\.test|email/i)
  })

  it('keeps the members and says so when the body changes cannot be loaded', async () => {
    renderCard({ bodyError: new Error('secret detail from the server') })
    await memberRow('Alice')
    expect(await screen.findByRole('alert')).toHaveTextContent('Body changes could not be loaded.')
    expect(document.body.textContent).not.toMatch(/secret/)
    // The rows stay, but show no body table, so a failed read is never shown as "not logged".
    const alice = await memberRow('Alice')
    expect(within(alice).queryByRole('table')).not.toBeInTheDocument()
    expect(within(alice).queryByText('not logged')).not.toBeInTheDocument()
  })

  it('shows the empty state, and reads no body changes, when nothing is published yet', async () => {
    const { service } = renderCard({ report: null })
    expect(await screen.findByText(/No report yet\./)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Week summary' })).toBeInTheDocument()
    expect(service.bodyChanges).not.toHaveBeenCalled()
  })

  it('shows the same empty state, and calls nothing, when Supabase is not configured', () => {
    const { service } = renderCard({ isConfigured: false })
    expect(screen.getByText(/The weekly report is published each Sunday/)).toBeInTheDocument()
    expect(service.latestReport).not.toHaveBeenCalled()
    expect(service.bodyChanges).not.toHaveBeenCalled()
  })

  it('shows the placeholder, and calls nothing, for a signed-in person who is not a member', async () => {
    const { service } = renderCard({ access: NON_MEMBER })
    expect(
      await screen.findByText(/The weekly report is published each Sunday/),
    ).toBeInTheDocument()
    expect(service.latestReport).not.toHaveBeenCalled()
  })
})
