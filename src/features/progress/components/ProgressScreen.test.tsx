import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  CheckinServiceContext,
  istDay,
  istWeekStart,
  type BodyCheckin,
  type DailyCheckin,
} from '@/features/checkins'
import { ReportHistoryServiceContext, type OwnReportLine } from '@/features/weekly-report'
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
  /** The member's own published lines, newest first. */
  lines?: OwnReportLine[]
  /** The published reports cannot be read. */
  reportsFail?: boolean
  /** Where the router starts, for the deep link. */
  entry?: string
  /** The year of days behind the charts cannot be read (this week still can). */
  yearFails?: boolean
}

/** Shows where the router is, so a test can see the deep link taken off the address. */
function Where() {
  const location = useLocation()
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>
}

function renderScreen({
  access = MEMBER,
  daily = [],
  workoutDays = [],
  body = [],
  lines = [],
  reportsFail = false,
  entry = '/progress',
  yearFails = false,
}: Options = {}) {
  const checkins = fakeCheckinService({ daily, workoutDays, body })
  if (yearFails) {
    const week = checkins.listDailyCheckins.getMockImplementation()
    checkins.listDailyCheckins.mockImplementation((userId, from, to) =>
      from === WEEK_START && week
        ? week(userId, from, to)
        : Promise.reject(new AppError('network')),
    )
  }
  const history = fakeReportHistoryService({ weeks: lines })
  if (reportsFail) history.listOwnWeeks.mockRejectedValue(new AppError('network'))
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const utils = render(
    <MemoryRouter initialEntries={[entry]}>
      <Where />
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

function line(weekStart: string, targetsHit: number, streak: number): OwnReportLine {
  return { weekStart, sleepDays: 7, workoutDays: 3, stepsDays: 1, targetsHit, streak }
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
  it('has its serif sections in order, and no daily form (that lives on Home)', async () => {
    renderScreen()
    await section('This week so far')
    await screen.findByRole('heading', { level: 2, name: 'Daily habits' })
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual([
      'This week so far',
      'Body check-in',
      'My goal',
      'Body trends',
      'Daily habits',
      'My ratings',
      'Progress photos',
      'Check-in history',
    ])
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
    const [alert] = await screen.findAllByRole('alert')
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
    const week = await section('This week so far')
    expect(await within(week).findByText(/Nothing logged yet this week/)).toBeInTheDocument()
    expect(within(week).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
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
      within(body).queryByRole('button', { name: 'Add this week’s values' }),
    ).not.toBeInTheDocument()
  })

  it('shows the latest weekly entry with its week labelled when this week is not saved', async () => {
    renderScreen({ body: [weekly(LAST_WEEK, { weightKg: 81, waistCm: 90 })] })
    const body = await section('Body check-in')
    expect(await within(body).findByText(/Latest, week of 7 Dec/i)).toBeInTheDocument()
    expect(within(body).getByText('81 kg')).toBeInTheDocument()
    expect(within(body).getByText('90 cm')).toBeInTheDocument()
  })

  it('opens the weigh-in sheet to add this week’s values, without leaving the page', async () => {
    renderScreen({ body: [weekly(LAST_WEEK, { isJoin: true, weightKg: 84 })] })
    const body = await section('Body check-in')
    await userEvent.click(
      await within(body).findByRole('button', { name: 'Add this week’s values' }),
    )
    const sheet = await screen.findByRole('dialog', { name: 'Weekly weigh-in' })
    expect(within(sheet).getByLabelText('Weight (kg)')).toBeInTheDocument()
    expect(within(sheet).getByText(/Only you can see these/)).toBeInTheDocument()
    expect(screen.getByTestId('where')).toHaveTextContent('/progress')
    expect(screen.queryByRole('link', { name: 'Add this week’s values' })).not.toBeInTheDocument()
  })

  it('saves from the sheet, closes it, and shows the week as saved', async () => {
    const { checkins } = renderScreen({ body: [weekly(LAST_WEEK, { isJoin: true, weightKg: 84 })] })
    const body = await section('Body check-in')
    await userEvent.click(
      await within(body).findByRole('button', { name: 'Add this week’s values' }),
    )
    const sheet = await screen.findByRole('dialog', { name: 'Weekly weigh-in' })
    await userEvent.type(within(sheet).getByLabelText('Weight (kg)'), '83.4')
    await userEvent.click(within(sheet).getByRole('button', { name: /Save/ }))
    await waitFor(() => expect(checkins.saveBodyCheckin).toHaveBeenCalled())
    expect(checkins.saveBodyCheckin.mock.calls[0]?.[0]).toMatchObject({
      isJoin: false,
      weekStart: WEEK_START,
      weightKg: 83.4,
    })
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Weekly weigh-in' })).not.toBeInTheDocument(),
    )
    expect(await within(body).findByText('Saved for this week')).toBeInTheDocument()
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
  it('offers a starting point that opens the weigh-in sheet at the starting point form', async () => {
    renderScreen()
    const body = await section('Body check-in')
    expect(await within(body).findByRole('heading', { name: 'Add a starting point' })).toBeVisible()
    await userEvent.click(within(body).getByRole('button', { name: 'Add a starting point' }))
    const sheet = await screen.findByRole('dialog', { name: 'Weekly weigh-in' })
    expect(within(sheet).getByRole('heading', { name: 'Your starting point' })).toBeInTheDocument()
  })

  it('remembers, per person on this device, a skipped starting point in the sheet', async () => {
    const first = renderScreen()
    const body = await section('Body check-in')
    await userEvent.click(await within(body).findByRole('button', { name: 'Add a starting point' }))
    const sheet = await screen.findByRole('dialog', { name: 'Weekly weigh-in' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Skip the starting point' }))
    expect(await within(sheet).findByText(/Takes a minute/)).toBeInTheDocument()
    expect(window.localStorage.getItem(`themirror.baseline-skipped.${TEST_USER.id}`)).toBe('1')
    first.unmount()

    renderScreen()
    const again = await section('Body check-in')
    await userEvent.click(
      await within(again).findByRole('button', { name: 'Add a starting point' }),
    )
    const reopened = await screen.findByRole('dialog', { name: 'Weekly weigh-in' })
    // No starting point form this time: straight to this week’s values.
    expect(await within(reopened).findByText(/Takes a minute/)).toBeInTheDocument()
    expect(
      within(reopened).queryByRole('heading', { name: 'Your starting point' }),
    ).not.toBeInTheDocument()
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
    // A quiet button remains, so the action is never lost.
    expect(screen.getByRole('button', { name: 'Add a starting point' })).toBeInTheDocument()
  })

  it('is gone once a baseline is saved', async () => {
    renderScreen({ body: [weekly(LAST_WEEK, { isJoin: true, weightKg: 84 })] })
    await screen.findByText('Where you started')
    expect(screen.queryByRole('button', { name: 'Add a starting point' })).not.toBeInTheDocument()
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

  /** A measure's card, by its serif heading. */
  async function card(name: string): Promise<HTMLElement> {
    const trends = await section('Body trends')
    const found = within(trends).getByRole('heading', { level: 3, name }).closest('section')
    if (!found) throw new Error(`no card for ${name}`)
    return found
  }

  it('is labelled private and shows weight, waist and body fat together', async () => {
    renderScreen({ body: series })
    const trends = await section('Body trends')
    expect(within(trends).getByText('Only you can see these')).toBeInTheDocument()
    expect(
      within(trends)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['Weight', 'Waist', 'Body fat'])
    expect(await within(trends).findAllByRole('group', { name: /over time/ })).toHaveLength(2)
  })

  it('writes the latest value and the change over the range in plain, neutral words', async () => {
    renderScreen({ body: series })
    const weight = await card('Weight')
    expect(await within(weight).findByText('80.8 kg', { selector: 'p' })).toBeInTheDocument()
    expect(within(weight).getByText('1.6 kg lower since you started')).toBeInTheDocument()
    expect(weight).not.toHaveTextContent(/better|worse|improv|gain|lost/i)
  })

  it('names the week it compares with in the table, and the weeks not logged in between', async () => {
    renderScreen({ body: series })
    const waist = await card('Waist')
    const table = await within(waist).findByRole('table', {
      name: 'Waist by week, the last 3 months',
    })
    expect(
      within(table).getByRole('row', {
        name: /Week of 14 Dec 89\.5 cm 0\.5 cm lower than the week of 30 Nov \(1 week not logged in between\)/,
      }),
    ).toBeInTheDocument()
    expect(
      within(table).getByRole('row', { name: /Starting point, week of 23 Nov 91 cm First entry/ }),
    ).toBeInTheDocument()
  })

  it('says how many weeks were not logged, and hides the drawing from screen readers', async () => {
    renderScreen({ body: series })
    const waist = await card('Waist')
    const figure = within(waist).getByRole('figure')
    expect(
      within(figure).getByText(/Waist by week, 23 Nov to 15 Dec\. 1 week not logged\./),
    ).toBeInTheDocument()
    expect(figure.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    // The gap is a dashed bridge, with a key that says what the hollow mark is.
    expect(figure.querySelectorAll('path[stroke-dasharray]')).toHaveLength(1)
    expect(within(figure).getByText('Not logged')).toBeInTheDocument()
  })

  it('moves between entries with the arrow keys and reads each one out', async () => {
    renderScreen({ body: series })
    const weight = await card('Weight')
    const chart = await within(weight).findByRole('group', { name: /Weight over time/ })
    chart.focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(within(chart).getByRole('status')).toHaveTextContent(
      'Week of 14 Dec: 80.8 kg. 0.2 kg lower than last week.',
    )
    await userEvent.keyboard('{ArrowLeft}')
    expect(within(chart).getByRole('status')).toHaveTextContent('Week of 7 Dec: 81 kg.')
    await userEvent.keyboard('{Home}')
    expect(within(chart).getByRole('status')).toHaveTextContent(
      'Starting point, week of 23 Nov: 82.4 kg. First entry.',
    )
    await userEvent.keyboard('{Escape}')
    expect(within(chart).getByRole('status')).toHaveTextContent('')
  })

  it('shows a tooltip with the value, the week and the change for the selected entry', async () => {
    renderScreen({ body: series })
    const weight = await card('Weight')
    const chart = await within(weight).findByRole('group', { name: /Weight over time/ })
    chart.focus()
    await userEvent.keyboard('{End}')
    const tooltip = chart.querySelector('div[aria-hidden="true"]')
    expect(tooltip).toHaveTextContent('80.8 kg')
    expect(tooltip).toHaveTextContent('Week of 14 Dec')
    expect(tooltip).toHaveTextContent('0.2 kg lower than last week')
  })

  it('says "Not logged" and asks for a first value when there is nothing to draw', async () => {
    renderScreen()
    const trends = await section('Body trends')
    expect(await within(trends).findAllByText('Not logged')).toHaveLength(3)
    expect(within(trends).getAllByText(/Log your first value/)).toHaveLength(3)
    expect(within(trends).queryByRole('group', { name: /over time/ })).not.toBeInTheDocument()
  })

  it('asks for a second week when there is one point', async () => {
    renderScreen({ body: [weekly(WEEK_START, { weightKg: 80.8 })] })
    const weight = await card('Weight')
    expect(await within(weight).findByText('80.8 kg', { selector: 'p' })).toBeInTheDocument()
    expect(within(weight).getByText('Log one more week to see a change.')).toBeInTheDocument()
  })

  it('has a time range that starts at 3M and is remembered on this device', async () => {
    const first = renderScreen({ body: series })
    const range = await screen.findByRole('group', { name: 'Time range for the charts' })
    expect(
      within(range).getByRole('button', { name: 'last 3 months', pressed: true }),
    ).toBeVisible()
    expect(
      within(range)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['1M', '3M', '6M', '1Y', 'All'])
    await userEvent.click(within(range).getByRole('button', { name: 'last 6 months' }))
    expect(
      within(range).getByRole('button', { name: 'last 6 months', pressed: true }),
    ).toBeVisible()
    expect(window.localStorage.getItem(`themirror.progress-range.${TEST_USER.id}`)).toBe('6M')
    first.unmount()

    renderScreen({ body: series })
    const again = await screen.findByRole('group', { name: 'Time range for the charts' })
    expect(
      within(again).getByRole('button', { name: 'last 6 months', pressed: true }),
    ).toBeVisible()
  })

  it('ignores a stored range it does not know', async () => {
    window.localStorage.setItem(`themirror.progress-range.${TEST_USER.id}`, 'forever')
    renderScreen({ body: series })
    const range = await screen.findByRole('group', { name: 'Time range for the charts' })
    expect(
      within(range).getByRole('button', { name: 'last 3 months', pressed: true }),
    ).toBeVisible()
  })

  it('says when the chosen range holds nothing, and shows the older entries on a longer range', async () => {
    renderScreen({
      body: [
        weekly(addDays(WEEK_START, -140), { weightKg: 84 }),
        weekly(addDays(WEEK_START, -133), { weightKg: 83.6 }),
      ],
    })
    const weight = await card('Weight')
    expect(
      await within(weight).findByText('Nothing in the last 3 months. Try a longer range.'),
    ).toBeInTheDocument()
    expect(within(weight).queryByRole('group', { name: /over time/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'last year' }))
    expect(
      await within(weight).findByRole('group', { name: /Weight over time/ }),
    ).toBeInTheDocument()
    expect(within(weight).getByText('83.6 kg', { selector: 'p' })).toBeInTheDocument()
  })
})

describe('ProgressScreen: daily habits', () => {
  /** A habit's card, by its serif heading. */
  async function habit(name: string): Promise<HTMLElement> {
    const habits = await section('Daily habits')
    const found = within(habits).getByRole('heading', { level: 3, name }).closest('section')
    if (!found) throw new Error(`no card for ${name}`)
    return found
  }

  /** Thirty days of check-ins up to today, with the day before yesterday left out. */
  const month = Array.from({ length: 30 }, (_, index) => addDays(TODAY, -index))
    .filter((day) => day !== addDays(TODAY, -2))
    .map((day, index) => full(day, { sleepHours: index % 2 === 0 ? 7.5 : 6, stepsK: 9 }))

  it('has sleep, steps, workouts and the week by week strip', async () => {
    renderScreen({ daily: month })
    const habits = await section('Daily habits')
    expect(
      within(habits)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['Sleep', 'Steps', 'Workouts', 'Week by week'])
  })

  it('draws one bar a day on a short range and says so', async () => {
    renderScreen({ daily: month })
    await userEvent.click(await screen.findByRole('button', { name: 'last month' }))
    const sleep = await habit('Sleep')
    expect(await within(sleep).findByText(/One bar a day, 16 Nov to 15 Dec\./)).toBeInTheDocument()
    expect(
      within(sleep).getByText(/1 day with nothing logged, drawn as dashed outlines/),
    ).toBeInTheDocument()
  })

  it('averages by week on a long range and says so in the caption', async () => {
    const twoMonths = Array.from({ length: 60 }, (_, index) => full(addDays(TODAY, -index)))
    renderScreen({ daily: twoMonths })
    const sleep = await habit('Sleep')
    expect(
      await within(sleep).findByText(/Each bar is one week: the average of the days logged/),
    ).toBeInTheDocument()
  })

  it('never writes a day with nothing logged as zero, in the tooltip or in the table', async () => {
    renderScreen({ daily: month })
    await userEvent.click(await screen.findByRole('button', { name: 'last month' }))
    const sleep = await habit('Sleep')
    const table = await within(sleep).findByRole('table', { name: /Sleep by day/ })
    expect(
      within(table).getByRole('row', { name: /Sun 13 Dec Sun 13 Dec: not logged/ }),
    ).toBeInTheDocument()
    expect(table).not.toHaveTextContent(/: 0h|0 hours/)
  })

  it('says whether a day reaches the target, with the words as well as the colour', async () => {
    renderScreen({ daily: month })
    await userEvent.click(await screen.findByRole('button', { name: 'last month' }))
    const sleep = await habit('Sleep')
    const chart = await within(sleep).findByRole('group', { name: /Sleep by day/ })
    chart.focus()
    await userEvent.keyboard('{End}')
    expect(within(chart).getByRole('status')).toHaveTextContent(
      'Tue 15 Dec: 7.5h, at or above the 7h target',
    )
    await userEvent.keyboard('{ArrowLeft}')
    expect(within(chart).getByRole('status')).toHaveTextContent(
      'Mon 14 Dec: 6h, below the 7h target',
    )
  })

  it('draws the workouts as a grid of days with a column for each week', async () => {
    renderScreen({ daily: month, workoutDays: [dayAt(0)] })
    const workouts = await habit('Workouts')
    const chart = await within(workouts).findByRole('group', { name: /Workout days by week/ })
    chart.focus()
    await userEvent.keyboard('{End}')
    expect(within(chart).getByRole('status')).toHaveTextContent(/^Week of 14 Dec: \d workouts?/)
    expect(
      within(workouts).getByText(/A column for each week, Monday at the top/),
    ).toBeInTheDocument()
  })

  it('draws the published weeks as three marks each, with the streak from the member’s own line', async () => {
    renderScreen({
      daily: month,
      lines: [{ ...line(LAST_WEEK, 3, 4), sleepDays: 7, workoutDays: 3, stepsDays: 3 }],
    })
    const weeks = await habit('Week by week')
    expect(await within(weeks).findByText('Streak: 4 weeks in a row.')).toBeInTheDocument()
    const table = within(weeks).getByRole('table', { name: 'Targets by published week' })
    expect(
      within(table).getByRole('row', {
        name: /7 to 13 Dec 3 of 3 targets\. Sleep 7 of 7 nights, workouts 3, steps 3\./,
      }),
    ).toBeInTheDocument()
  })

  it('says there are no published weeks yet, instead of drawing empty marks', async () => {
    renderScreen({ daily: month })
    const weeks = await habit('Week by week')
    expect(
      await within(weeks).findByText(/No published weeks yet|No streak running/),
    ).toBeInTheDocument()
  })

  it('has a calm all-not-logged chart for a member with no check-ins at all', async () => {
    renderScreen()
    const sleep = await habit('Sleep')
    expect(await within(sleep).findByRole('group', { name: /Sleep by/ })).toBeInTheDocument()
    expect(sleep).not.toHaveTextContent(/: 0h/)
  })

  it('shows a safe message, with a retry, when the year of days cannot be read', async () => {
    renderScreen({ yearFails: true })
    const alerts = await screen.findAllByRole('alert')
    expect(alerts[0]).toHaveTextContent("We couldn't reach the server")
    expect(
      within(alerts[0] ?? document.body).getByRole('button', { name: 'Try again' }),
    ).toBeInTheDocument()
    // The rest of the page still works.
    expect(
      await screen.findByRole('heading', { level: 2, name: 'This week so far' }),
    ).toBeInTheDocument()
  })
})

describe('ProgressScreen: the weigh-in deep link', () => {
  it('opens the weigh-in sheet for /progress?weighin=1 and takes the parameter off the address', async () => {
    renderScreen({ entry: '/progress?weighin=1&tab=x' })
    expect(await screen.findByRole('dialog', { name: 'Weekly weigh-in' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/progress?tab=x'))
  })

  it('does not open the sheet for a plain visit', async () => {
    renderScreen()
    await section('This week so far')
    expect(screen.queryByRole('dialog', { name: 'Weekly weigh-in' })).not.toBeInTheDocument()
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
      lines: [line(LAST_WEEK, 2, 1)],
    })
    const history = await section('Check-in history')
    expect(
      await within(history).findByText('2 of 3 targets in the report, 1 week in a row'),
    ).toBeInTheDocument()
    // Only the member's own line is ever asked for, so no other numbers can reach the screen.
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
    const toggle = await within(history).findByRole('button', { name: 'See every day' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    // The table is not built until the disclosure is opened.
    expect(
      within(history).queryByRole('region', { name: 'Your check-ins' }),
    ).not.toBeInTheDocument()
    expect(within(history).queryByRole('table')).not.toBeInTheDocument()

    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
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
    await userEvent.click(await within(history).findByRole('button', { name: 'See every day' }))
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
    await userEvent.click(await within(history).findByRole('button', { name: 'See every day' }))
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
