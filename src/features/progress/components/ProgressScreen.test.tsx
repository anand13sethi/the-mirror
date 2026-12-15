import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  CheckinServiceContext,
  istDay,
  istWeekStart,
  type BodyCheckin,
  type DailyCheckin,
} from '@/features/checkins'
import {
  ReportHistoryServiceContext,
  type LatestReport,
  type ReportMember,
} from '@/features/weekly-report'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { fakeReportHistoryService } from '@/test/fake-report-history-service'
import { TestProviders } from '@/test/TestProviders'
import { ProgressScreen } from './ProgressScreen'

// The clock is pinned in beforeEach, so the screen's "today" and the test's cannot differ across
// IST midnight. Fake data only, and dates taken from that pinned day (Tuesday 15 December 2026).
const PINNED_NOW = new Date('2026-12-15T10:00:00+05:30')
const TODAY = istDay(PINNED_NOW)
const WEEK_START = istWeekStart(TODAY)
const LAST_WEEK = addDays(WEEK_START, -7)
/** The day `offset` days into this week (0 is Monday). */
const dayAt = (offset: number) => addDays(WEEK_START, offset)

type Options = {
  access?: typeof MEMBER
  daily?: DailyCheckin[]
  workoutDays?: string[]
  body?: BodyCheckin[]
  reports?: LatestReport[]
  /** The published reports cannot be read. */
  reportsFail?: boolean
}

function renderScreen({
  access = MEMBER,
  daily = [],
  workoutDays = [],
  body = [],
  reports = [],
  reportsFail = false,
}: Options = {}) {
  const checkins = fakeCheckinService({ daily, workoutDays, body })
  const history = fakeReportHistoryService({ reports })
  if (reportsFail) history.listReports.mockRejectedValue(new AppError('network'))
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const utils = render(
    <MemoryRouter>
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={queryClient}
        accessService={fakeAccessService(access)}
      >
        <CheckinServiceContext value={checkins}>
          <ReportHistoryServiceContext value={history}>
            <ProgressScreen />
          </ReportHistoryServiceContext>
        </CheckinServiceContext>
      </TestProviders>
    </MemoryRouter>,
  )
  return { checkins, history, ...utils }
}

const full = (day: string, overrides: Partial<DailyCheckin> = {}): DailyCheckin => ({
  id: `d-${day}`,
  day,
  sleepHours: 7,
  workout: true,
  stepsK: 8,
  ...overrides,
})

const weekly = (weekStart: string, overrides: Partial<BodyCheckin> = {}): BodyCheckin => ({
  id: `w-${weekStart}`,
  weekStart,
  isJoin: false,
  weightKg: null,
  waistCm: null,
  bodyFatPct: null,
  ...overrides,
})

function report(weekStart: string, members: ReportMember[]): LatestReport {
  return { weekStart, publishedAt: `${addDays(weekStart, 6)}T17:30:00Z`, members }
}

function member(userId: string, targetsHit: number, streak: number, displayName = 'Me') {
  return {
    userId,
    displayName,
    sleepDays: 0,
    workoutDays: 0,
    stepsDays: 0,
    targetsHit,
    score: 0,
    streak,
  }
}

/** The section named by its serif heading, so each can be checked on its own. */
async function section(name: string): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { level: 2, name })
  const found = heading.closest('section')
  if (!found) throw new Error(`no section for ${name}`)
  return found
}

/** The list row of a target, found by its heading. */
async function targetRow(label: string): Promise<HTMLElement> {
  const week = await section('This week so far')
  const row = within(week).getByRole('heading', { level: 3, name: label }).closest('li')
  if (!row) throw new Error(`no target row for ${label}`)
  return row
}

beforeEach(() => {
  vi.setSystemTime(PINNED_NOW)
  // The baseline hide is remembered on the device, so each test starts without it.
  window.localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ProgressScreen: structure', () => {
  it('has four serif sections, in order, and no daily form (that lives on Home)', async () => {
    renderScreen()
    await section('This week so far')
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['This week so far', 'Body check-in', 'Body trends', 'Check-in history'])
    expect(screen.queryByRole('button', { name: 'Start check-in' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save check-in' })).not.toBeInTheDocument()
  })
})

describe('ProgressScreen: access and errors', () => {
  it('tells the Ghost that check-ins are for members, and reads no check-ins', async () => {
    const { checkins } = renderScreen({ access: ADMIN })
    expect(
      await screen.findByRole('heading', { name: 'Check-ins are for members' }),
    ).toBeInTheDocument()
    expect(checkins.listDailyCheckins).not.toHaveBeenCalled()
  })

  it('shows a safe message, with a retry, when the week cannot be read', async () => {
    const { checkins } = renderScreen()
    checkins.listDailyCheckins.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'This week so far' })).toBeInTheDocument()
  })
})

describe('ProgressScreen: this week so far', () => {
  it('counts the targets from the member’s own rows and workout posts, in plain words', async () => {
    renderScreen({
      daily: [
        full(dayAt(0), { sleepHours: 7, workout: null, stepsK: 8 }),
        full(dayAt(1), { sleepHours: 6.9, workout: true, stepsK: 8.5 }),
      ],
      workoutDays: [dayAt(3)],
    })
    const sleep = await targetRow('Sleep')
    expect(within(sleep).getByText('7 hours or more, every night.')).toBeInTheDocument()
    expect(within(sleep).getByText(/1 of 7 so far/)).toBeInTheDocument()
    const workout = await targetRow('Workout')
    expect(
      within(workout).getByText('Any day with a workout counts. A workout post counts too.'),
    ).toBeInTheDocument()
    expect(within(workout).getByText(/2 of 3 so far/)).toBeInTheDocument()
    const steps = await targetRow('Steps')
    expect(within(steps).getByText('8K or more, on at least 3 days.')).toBeInTheDocument()
    expect(within(steps).getByText(/2 of 3 so far/)).toBeInTheDocument()
    expect(within(steps).getByText(/1 to go/)).toBeInTheDocument()
  })

  it('shows the real count, never capped, and says the target is met', async () => {
    renderScreen({ workoutDays: [dayAt(0), dayAt(1), dayAt(2), dayAt(3), dayAt(4)] })
    const workout = await targetRow('Workout')
    expect(within(workout).getByText(/5 of 3 so far/)).toBeInTheDocument()
    expect(within(workout).getByText(/target met/)).toBeInTheDocument()
  })

  it('gives every day a text alternative: met, not met, not logged, still to come', async () => {
    renderScreen({
      daily: [full(dayAt(0), { sleepHours: 7.5 }), full(dayAt(1), { sleepHours: 6.5 })],
    })
    const sleep = await targetRow('Sleep')
    const days = within(within(sleep).getByRole('list', { name: 'Sleep by day' }))
      .getAllByRole('listitem')
      .map((item) => item.querySelector('.sr-only')?.textContent)
    expect(days).toEqual([
      'Mon: met, 7.5 hours',
      'Tue (today): not met, 6.5 hours',
      'Wed: still to come',
      'Thu: still to come',
      'Fri: still to come',
      'Sat: still to come',
      'Sun: still to come',
    ])
  })

  it('says a day not logged yet is "not logged yet" for today and "not logged" for past days', async () => {
    renderScreen({ daily: [full(dayAt(1))] })
    const steps = await targetRow('Steps')
    const days = within(within(steps).getByRole('list', { name: 'Steps by day' }))
      .getAllByRole('listitem')
      .map((item) => item.querySelector('.sr-only')?.textContent)
    expect(days[0]).toBe('Mon: not logged')
    expect(days[1]).toBe('Tue (today): met, 8 thousand steps')
  })

  it('hides the drawn markers from assistive technology', async () => {
    renderScreen({ daily: [full(dayAt(0))] })
    const sleep = await targetRow('Sleep')
    const list = within(sleep).getByRole('list', { name: 'Sleep by day' })
    expect(list.querySelectorAll('[aria-hidden="true"]').length).toBeGreaterThan(0)
    for (const item of within(list).getAllByRole('listitem')) {
      expect(item.querySelector('.sr-only')).not.toBeNull()
    }
  })

  it('says once, calmly, that a blank day counts as a miss', async () => {
    renderScreen()
    expect(
      await screen.findByText('A day left blank counts as a miss for these targets.'),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/counts as a miss/)).toHaveLength(1)
  })

  it('points to Home when nothing is saved this week yet', async () => {
    renderScreen()
    expect(await screen.findByText(/Nothing logged yet this week/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(within(await targetRow('Sleep')).getByText(/0 of 7 so far/)).toBeInTheDocument()
  })
})

describe('ProgressScreen: body check-in', () => {
  it('is labelled private and says it is never in the leaderboard', async () => {
    renderScreen()
    const body = await section('Body check-in')
    expect(within(body).getByText('Private')).toBeInTheDocument()
    expect(
      within(body).getByText('Only you can see this. It is never in the leaderboard.'),
    ).toBeInTheDocument()
  })

  it('shows blank values as exactly "Not logged", never zero or a miss', async () => {
    renderScreen({ body: [weekly(WEEK_START, { weightKg: 80.2 })] })
    const body = await section('Body check-in')
    expect(await within(body).findByText('80.2 kg')).toBeInTheDocument()
    const waist = within(body).getByText('Waist').closest('div')
    expect(waist).toHaveTextContent('Not logged')
    expect(body).not.toHaveTextContent(/\b0 cm|\b0 %|missed/i)
  })

  it('shows this week’s entry and a calm saved state instead of the action', async () => {
    renderScreen({ body: [weekly(WEEK_START, { weightKg: 80.2 })] })
    const body = await section('Body check-in')
    expect(await within(body).findByText('This week')).toBeInTheDocument()
    expect(within(body).getByText('Saved for this week')).toBeInTheDocument()
    expect(
      within(body).queryByRole('link', { name: 'Add this week’s values' }),
    ).not.toBeInTheDocument()
  })

  it('shows the latest weekly entry with its week labelled when this week is not saved', async () => {
    renderScreen({ body: [weekly(LAST_WEEK, { weightKg: 81, waistCm: 90 })] })
    const body = await section('Body check-in')
    expect(await within(body).findByText(/Latest, week of 7 Dec/i)).toBeInTheDocument()
    expect(within(body).getByText('81 kg')).toBeInTheDocument()
    expect(within(body).getByText('90 cm')).toBeInTheDocument()
  })

  it('links to the Metrics mode of Update to add this week’s values, with no inline form', async () => {
    renderScreen()
    const body = await section('Body check-in')
    expect(within(body).getByRole('link', { name: 'Add this week’s values' })).toHaveAttribute(
      'href',
      '/update?mode=metrics',
    )
    expect(screen.queryByLabelText('Weight (kg)')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Save (weekly|baseline)/ })).not.toBeInTheDocument()
  })

  it('shows where the person started, quietly, once a baseline exists', async () => {
    renderScreen({
      body: [weekly(LAST_WEEK, { isJoin: true, weightKg: 84, waistCm: 92 })],
    })
    const body = await section('Body check-in')
    expect(await within(body).findByText('Where you started')).toBeInTheDocument()
    expect(within(body).getByText('84 kg')).toBeInTheDocument()
    expect(within(body).queryByText('Add a starting point')).not.toBeInTheDocument()
  })
})

describe('ProgressScreen: baseline prompt', () => {
  it('offers a starting point as a link to the Metrics mode', async () => {
    renderScreen()
    const body = await section('Body check-in')
    expect(await within(body).findByRole('heading', { name: 'Add a starting point' })).toBeVisible()
    expect(within(body).getByRole('link', { name: 'Add a starting point' })).toHaveAttribute(
      'href',
      '/update?mode=metrics',
    )
  })

  it('can be skipped for this visit and comes back on the next one', async () => {
    const first = renderScreen()
    await userEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    expect(screen.queryByRole('heading', { name: 'Add a starting point' })).not.toBeInTheDocument()
    first.unmount()

    renderScreen()
    expect(await screen.findByRole('heading', { name: 'Add a starting point' })).toBeInTheDocument()
  })

  it('labels the hide button as this device only, and stays hidden once hidden', async () => {
    const first = renderScreen()
    await userEvent.click(await screen.findByRole('button', { name: 'Hide on this device' }))
    expect(screen.queryByRole('heading', { name: 'Add a starting point' })).not.toBeInTheDocument()
    first.unmount()

    renderScreen()
    await section('Body check-in')
    expect(screen.queryByRole('heading', { name: 'Add a starting point' })).not.toBeInTheDocument()
    // A quiet link remains, so the action is never lost.
    expect(screen.getByRole('link', { name: 'Add a starting point' })).toHaveAttribute(
      'href',
      '/update?mode=metrics',
    )
  })

  it('is gone once a baseline is saved', async () => {
    renderScreen({ body: [weekly(LAST_WEEK, { isJoin: true, weightKg: 84 })] })
    await screen.findByText('Where you started')
    expect(screen.queryByRole('link', { name: 'Add a starting point' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip for now' })).not.toBeInTheDocument()
  })
})

describe('ProgressScreen: body trends', () => {
  const series = [
    weekly(addDays(WEEK_START, -21), { isJoin: true, weightKg: 82.4, waistCm: 91 }),
    weekly(addDays(WEEK_START, -14), { weightKg: 81.4, waistCm: 90 }),
    weekly(addDays(WEEK_START, -7), { weightKg: 81, waistCm: null }),
    weekly(WEEK_START, { weightKg: 80.8, waistCm: 89.5 }),
  ]

  it('is labelled private and draws weight first, with changes in plain words', async () => {
    renderScreen({ body: series })
    const trends = await section('Body trends')
    expect(within(trends).getByText('Private')).toBeInTheDocument()
    expect(within(trends).getByRole('button', { name: 'Weight', pressed: true })).toBeVisible()
    expect(await within(trends).findByText('0.2 kg lower than last week')).toBeInTheDocument()
    expect(within(trends).getByText('1.6 kg lower since you started')).toBeInTheDocument()
  })

  it('switches the series with the segmented control', async () => {
    renderScreen({ body: series })
    const trends = await section('Body trends')
    await userEvent.click(within(trends).getByRole('button', { name: 'Waist' }))
    expect(within(trends).getByRole('button', { name: 'Waist', pressed: true })).toBeVisible()
    expect(within(trends).getByRole('button', { name: 'Weight', pressed: false })).toBeVisible()
    // Last week's waist was not logged, so this week compares with the week of 30 Nov.
    expect(
      await within(trends).findByText('0.5 cm lower than the week of 30 Nov'),
    ).toBeInTheDocument()
  })

  it('has a text alternative: a caption and a table that names the gap as "Not logged"', async () => {
    renderScreen({ body: series })
    const trends = await section('Body trends')
    await userEvent.click(within(trends).getByRole('button', { name: 'Waist' }))
    const figure = within(trends).getByRole('figure')
    expect(
      within(figure).getByText(/Waist by week, 23 Nov to 14 Dec\. 1 week not logged\./),
    ).toBeInTheDocument()
    const table = within(figure).getByRole('table', { name: 'Waist by week' })
    expect(
      within(table).getByRole('row', { name: /7 Dec to 13 Dec Not logged/ }),
    ).toBeInTheDocument()
    // The drawing itself is hidden from screen readers.
    expect(figure.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('says "Not logged" and asks for two weeks when there is nothing to draw', async () => {
    renderScreen()
    const trends = await section('Body trends')
    // The empty chart and both changes say exactly "Not logged".
    expect(await within(trends).findAllByText('Not logged')).toHaveLength(3)
    expect(within(trends).getByText('Log two weeks to see a trend')).toBeInTheDocument()
    expect(within(trends).queryByRole('figure')).not.toBeInTheDocument()
  })

  it('asks for a second week when there is one point', async () => {
    renderScreen({ body: [weekly(WEEK_START, { weightKg: 80.8 })] })
    const trends = await section('Body trends')
    expect(await within(trends).findByText('80.8 kg')).toBeInTheDocument()
    expect(within(trends).getByText('Log two weeks to see a trend')).toBeInTheDocument()
    expect(within(trends).getAllByText('Log one more week to see this')).toHaveLength(2)
  })
})

describe('ProgressScreen: check-in history', () => {
  it('lists recent weeks, newest first, with Complete, Incomplete and In progress', async () => {
    renderScreen({
      daily: [
        // Last week 7 to 13 Dec: Tuesday and Sunday missing.
        full('2026-12-07'),
        full('2026-12-09'),
        full('2026-12-10'),
        full('2026-12-11'),
        full('2026-12-12'),
        // This week so far.
        full('2026-12-14'),
      ],
    })
    const history = await section('Check-in history')
    const rows = await within(history).findAllByRole('listitem')
    expect(rows).toHaveLength(2)
    const [current, last] = rows
    if (!current || !last) throw new Error('missing rows')
    expect(within(current).getByRole('heading', { name: '14 to 20 Dec' })).toBeInTheDocument()
    expect(within(current).getByText('In progress')).toBeInTheDocument()
    expect(within(current).getByText(/Today is not logged yet/)).toBeInTheDocument()
    expect(within(last).getByRole('heading', { name: '7 to 13 Dec' })).toBeInTheDocument()
    expect(within(last).getByText('Incomplete')).toBeInTheDocument()
    expect(within(last).getByText('2 days not logged: Tue, Sun.')).toBeInTheDocument()
  })

  it('marks a week with every day saved as Complete', async () => {
    renderScreen({
      daily: [
        ...Array.from({ length: 7 }, (_, index) => full(addDays(LAST_WEEK, index))),
        full(TODAY),
      ],
    })
    const history = await section('Check-in history')
    expect(await within(history).findByText('Complete')).toBeInTheDocument()
    expect(within(history).getByText('All 7 days logged.')).toBeInTheDocument()
  })

  it('shows only the member’s own published targets and streak', async () => {
    renderScreen({
      daily: [
        ...Array.from({ length: 7 }, (_, index) => full(addDays(LAST_WEEK, index))),
        full(TODAY),
      ],
      reports: [
        report(LAST_WEEK, [member(TEST_USER.id, 2, 1), member('u-other', 3, 5, 'Other')]),
        // No line for the member this week, so nothing shows for it.
        report(addDays(LAST_WEEK, -7), [member('u-other', 3, 5, 'Other')]),
      ],
    })
    const history = await section('Check-in history')
    expect(
      await within(history).findByText('2 of 3 targets in the report, 1 week in a row'),
    ).toBeInTheDocument()
    // The other member's numbers never reach this section.
    expect(history).not.toHaveTextContent('Other')
    expect(history).not.toHaveTextContent('3 of 3')
  })

  it('still lists the weeks when the published reports cannot be read', async () => {
    renderScreen({ daily: [full(TODAY)], reportsFail: true })
    const history = await section('Check-in history')
    expect(await within(history).findByText('14 to 20 Dec')).toBeInTheDocument()
  })

  it('keeps every day behind a quiet "See every day" disclosure, with IST dates, newest first', async () => {
    renderScreen({
      daily: [
        { id: 'mon-7', day: '2026-12-07', sleepHours: null, workout: null, stepsK: null },
        { id: 'mon-14', day: '2026-12-14', sleepHours: 7, workout: true, stepsK: 8 },
        { id: 'tue-15', day: '2026-12-15', sleepHours: 6.5, workout: false, stepsK: 2 },
      ],
    })
    const history = await section('Check-in history')
    const summary = await within(history).findByText('See every day')
    const details = summary.closest('details')
    expect(details).not.toBeNull()
    expect(details).not.toHaveAttribute('open')

    await userEvent.click(summary)
    const table = within(history).getByRole('region', { name: 'Your check-ins' })
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Tue 15 Dec', 'Mon 14 Dec', 'Mon 7 Dec'])
    const row = within(table).getByRole('rowheader', { name: 'Mon 14 Dec' }).closest('tr')
    if (!row) throw new Error('no row for Mon 14 Dec')
    expect(within(row).getByText('7 hours')).toBeInTheDocument()
    expect(within(row).getByText('8k')).toBeInTheDocument()
    // Blanks are written out, never zero or a miss.
    const blank = within(table).getByRole('rowheader', { name: 'Mon 7 Dec' }).closest('tr')
    if (!blank) throw new Error('no row for Mon 7 Dec')
    expect(within(blank).getByText('Sleep not logged')).toBeInTheDocument()
    expect(within(blank).getAllByText('Not logged')).toHaveLength(2)
  })

  it('leaves out days older than 365 days from the every-day table', async () => {
    renderScreen({
      daily: [
        // 2026-12-15 minus 365 days is 2025-12-15, the oldest day in the window.
        full('2025-12-15'),
        full('2025-12-14'),
      ],
    })
    const history = await section('Check-in history')
    await userEvent.click(await within(history).findByText('See every day'))
    const table = within(history).getByRole('region', { name: 'Your check-ins' })
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Mon 15 Dec'])
  })

  it('says so in the every-day disclosure when there are no check-ins yet', async () => {
    renderScreen()
    const history = await section('Check-in history')
    await userEvent.click(await within(history).findByText('See every day'))
    expect(
      within(history).getByText(
        'No check-ins yet. Your check-ins from the last 365 days will show here.',
      ),
    ).toBeInTheDocument()
  })
})

describe('ProgressScreen: privacy', () => {
  it('shows no email anywhere', async () => {
    renderScreen({
      daily: [full(TODAY)],
      body: [weekly(LAST_WEEK, { isJoin: true, weightKg: 84 })],
    })
    await screen.findByText('Where you started')
    expect(document.body).not.toHaveTextContent('@')
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })
})
