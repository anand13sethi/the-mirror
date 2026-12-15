import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  CheckinServiceContext,
  istDay,
  istWeekStart,
  type BodyCheckin,
  type DailyCheckin,
} from '@/features/checkins'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { TestProviders } from '@/test/TestProviders'
import { ProgressScreen } from './ProgressScreen'

// The clock is pinned in beforeEach, so the screen's "today" and the test's cannot differ across
// IST midnight. Fake data only, and dates taken from that pinned day so "this week" is the one under test.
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
}

function renderScreen({ access = MEMBER, daily = [], workoutDays = [], body = [] }: Options = {}) {
  const checkins = fakeCheckinService({ daily, workoutDays, body })
  const accessService = fakeAccessService(access)
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const utils = render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={queryClient}
      accessService={accessService}
    >
      <CheckinServiceContext value={checkins}>
        <ProgressScreen />
      </CheckinServiceContext>
    </TestProviders>,
  )
  return { checkins, ...utils }
}

/** The list row of a target, found by its label, so the counts can be checked row by row. */
async function targetRow(label: string) {
  const row = (await screen.findByText(label, { selector: 'span' })).closest('li')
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

describe('ProgressScreen: access', () => {
  it('tells the Ghost that check-ins are for members, and reads no check-ins', async () => {
    const { checkins } = renderScreen({ access: ADMIN })
    expect(
      await screen.findByRole('heading', { name: 'Check-ins are for members' }),
    ).toBeInTheDocument()
    expect(checkins.listDailyCheckins).not.toHaveBeenCalled()
    expect(checkins.saveDailyCheckin).not.toHaveBeenCalled()
  })
})

describe('ProgressScreen: this week', () => {
  it('counts the targets from the member’s own rows and workout posts', async () => {
    renderScreen({
      daily: [
        { id: 'a', day: dayAt(0), sleepHours: 7, workout: null, stepsK: 8 },
        { id: 'b', day: dayAt(1), sleepHours: 6.9, workout: true, stepsK: 8.5 },
        { id: 'c', day: dayAt(2), sleepHours: null, workout: null, stepsK: null },
      ],
      workoutDays: [dayAt(3)],
    })
    expect(within(await targetRow('Sleep')).getByText('1 of 7 days')).toBeInTheDocument()
    expect(within(await targetRow('Workout')).getByText('2 of 3 days')).toBeInTheDocument()
    const steps = await targetRow('Steps')
    expect(within(steps).getByText('2 of 3 days')).toBeInTheDocument()
    expect(within(steps).queryByText('Target met')).not.toBeInTheDocument()
  })

  it('caps a shown count at its target, so it never reads "5 of 3 days"', async () => {
    renderScreen({ workoutDays: [dayAt(0), dayAt(1), dayAt(2), dayAt(3), dayAt(4)] })
    expect(within(await targetRow('Workout')).getByText('3 of 3 days')).toBeInTheDocument()
    expect(within(await targetRow('Workout')).getByText('Target met')).toBeInTheDocument()
  })

  it('marks a target as met once it is reached', async () => {
    renderScreen({ workoutDays: [dayAt(0), dayAt(1), dayAt(2)] })
    expect(within(await targetRow('Workout')).getByText('Target met')).toBeInTheDocument()
  })

  it('says so when nothing is saved this week yet', async () => {
    renderScreen()
    expect(await screen.findByText('No check-ins saved this week yet.')).toBeInTheDocument()
    expect(within(await targetRow('Sleep')).getByText('0 of 7 days')).toBeInTheDocument()
  })

  it('shows a safe message, with a retry, when the week cannot be read', async () => {
    const { checkins } = renderScreen()
    checkins.listDailyCheckins.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    // The rejection above is the first read; the screen retries through the Try again button.
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: "Today's check-in" })).toBeInTheDocument()
  })
})

describe("ProgressScreen: today's check-in", () => {
  it('shows what was saved today, and no form', async () => {
    renderScreen({
      daily: [{ id: 'today', day: TODAY, sleepHours: 7.5, workout: true, stepsK: 8 }],
    })
    expect(await screen.findByText('Already saved for today.')).toBeInTheDocument()
    expect(screen.getByText('7.5 hours')).toBeInTheDocument()
    expect(screen.getByText('8 thousand')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start check-in' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save check-in' })).not.toBeInTheDocument()
  })

  it('saves today once, then shows it as saved with no way to save again', async () => {
    const { checkins } = renderScreen()
    await userEvent.click(await screen.findByRole('button', { name: 'Start check-in' }))
    await userEvent.type(screen.getByLabelText('Sleep last night (hours)'), '7.5')
    await userEvent.click(screen.getByRole('radio', { name: 'Yes' }))
    await userEvent.type(screen.getByLabelText('Steps (thousands)'), '8')
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))

    expect(await screen.findByText('Already saved for today.')).toBeInTheDocument()
    await waitFor(() =>
      expect(checkins.saveDailyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        day: TODAY,
        sleepHours: 7.5,
        workout: true,
        stepsK: 8,
      }),
    )
    expect(checkins.saveDailyCheckin).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Save check-in' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start check-in' })).not.toBeInTheDocument()
  })

  it('pre-fills workout as yes from today’s workout post', async () => {
    renderScreen({ workoutDays: [TODAY] })
    await userEvent.click(await screen.findByRole('button', { name: 'Start check-in' }))
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked()
  })

  it('shows a safe message, never the server text, when the save fails', async () => {
    const { checkins } = renderScreen()
    checkins.saveDailyCheckin.mockRejectedValueOnce(
      new Error('new row violates row-level security policy for table "daily_checkins"'),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Start check-in' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(alert).not.toHaveTextContent(/row-level|daily_checkins/)
  })
})

describe('ProgressScreen: body', () => {
  it('shows blank body fields as "not logged", never as zero or a miss', async () => {
    renderScreen({
      body: [
        {
          id: 'w',
          weekStart: LAST_WEEK,
          isJoin: false,
          weightKg: 80.2,
          waistCm: null,
          bodyFatPct: null,
        },
        {
          id: 'j',
          weekStart: LAST_WEEK,
          isJoin: true,
          weightKg: null,
          waistCm: null,
          bodyFatPct: null,
        },
      ],
    })
    expect(await screen.findByText('80.2 kg')).toBeInTheDocument()
    // Two blanks in the latest weekly entry and three in the baseline.
    expect(screen.getAllByText('not logged')).toHaveLength(5)
  })

  it('shows empty states when there is no weekly entry or baseline yet', async () => {
    renderScreen()
    expect(await screen.findByText('No weekly check-in yet.')).toBeInTheDocument()
    expect(screen.getByText('No baseline yet.')).toBeInTheDocument()
  })

  it('saves this week’s body check-in, then shows it as saved', async () => {
    const { checkins } = renderScreen({ body: [] })
    await userEvent.click(await screen.findByRole('button', { name: 'Log this week' }))
    await userEvent.type(screen.getByLabelText('Weight (kg)'), '80.5')
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly check-in' }))
    expect(await screen.findByText('Saved for this week')).toBeInTheDocument()
    expect(checkins.saveBodyCheckin).toHaveBeenCalledWith({
      userId: TEST_USER.id,
      weekStart: WEEK_START,
      isJoin: false,
      weightKg: 80.5,
      waistCm: null,
      bodyFatPct: null,
    })
    expect(screen.queryByRole('button', { name: 'Log this week' })).not.toBeInTheDocument()
  })
})

describe('ProgressScreen: baseline prompt', () => {
  it('can be skipped for this visit and comes back on the next one', async () => {
    const first = renderScreen()
    await userEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))
    expect(screen.queryByRole('heading', { name: 'Add your baseline' })).not.toBeInTheDocument()
    first.unmount()

    renderScreen()
    expect(await screen.findByRole('heading', { name: 'Add your baseline' })).toBeInTheDocument()
  })

  it('labels the hide button as this device only', async () => {
    renderScreen()
    expect(await screen.findByRole('button', { name: 'Hide on this device' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument()
  })

  it('stays hidden on this device once hidden', async () => {
    const first = renderScreen()
    await userEvent.click(await screen.findByRole('button', { name: 'Hide on this device' }))
    expect(screen.queryByRole('heading', { name: 'Add your baseline' })).not.toBeInTheDocument()
    first.unmount()

    renderScreen()
    expect(await screen.findByRole('button', { name: 'Start check-in' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Add your baseline' })).not.toBeInTheDocument()
  })

  it('Add baseline on the body card opens the baseline form after the prompt is hidden', async () => {
    const { checkins } = renderScreen()
    await userEvent.click(await screen.findByRole('button', { name: 'Hide on this device' }))
    expect(screen.queryByRole('heading', { name: 'Add your baseline' })).not.toBeInTheDocument()

    const baseline = screen.getByRole('region', { name: 'Baseline' })
    await userEvent.click(within(baseline).getByRole('button', { name: 'Add baseline' }))
    await userEvent.type(screen.getByLabelText('Weight (kg)'), '84')
    await userEvent.click(screen.getByRole('button', { name: 'Save baseline' }))

    await waitFor(() =>
      expect(checkins.saveBodyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        weekStart: WEEK_START,
        isJoin: true,
        weightKg: 84,
        waistCm: null,
        bodyFatPct: null,
      }),
    )
    expect(await within(baseline).findByText('84 kg')).toBeInTheDocument()
  })

  it('is hidden once the baseline is saved', async () => {
    renderScreen({
      body: [
        {
          id: 'j',
          weekStart: LAST_WEEK,
          isJoin: true,
          weightKg: 84,
          waistCm: null,
          bodyFatPct: null,
        },
      ],
    })
    expect(await screen.findByText('84 kg')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Add your baseline' })).not.toBeInTheDocument()
  })
})

describe('ProgressScreen: privacy', () => {
  it('shows no email anywhere', async () => {
    renderScreen({
      daily: [{ id: 'today', day: TODAY, sleepHours: 7, workout: true, stepsK: 8 }],
      body: [
        {
          id: 'j',
          weekStart: LAST_WEEK,
          isJoin: true,
          weightKg: 84,
          waistCm: null,
          bodyFatPct: null,
        },
      ],
    })
    await screen.findByText('Already saved for today.')
    expect(document.body).not.toHaveTextContent('@')
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })
})
