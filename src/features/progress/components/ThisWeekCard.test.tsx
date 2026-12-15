import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  CheckinServiceContext,
  istDay,
  istWeekStart,
  type DailyCheckin,
} from '@/features/checkins'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { TestProviders } from '@/test/TestProviders'
import { ThisWeekCard } from './ThisWeekCard'

// Pinned clock, as in ProgressScreen.test.tsx: "this week" is the one under test on every run.
const PINNED_NOW = new Date('2026-12-15T10:00:00+05:30')
const WEEK_START = istWeekStart(istDay(PINNED_NOW))
const dayAt = (offset: number) => addDays(WEEK_START, offset)

function renderCard({
  access = MEMBER,
  daily = [] as DailyCheckin[],
  workoutDays = [] as string[],
} = {}) {
  const checkins = fakeCheckinService({ daily, workoutDays, body: [] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={queryClient}
      accessService={fakeAccessService(access)}
    >
      <CheckinServiceContext value={checkins}>
        <ThisWeekCard />
      </CheckinServiceContext>
    </TestProviders>,
  )
  return { checkins }
}

beforeEach(() => {
  vi.setSystemTime(PINNED_NOW)
})

describe('ThisWeekCard', () => {
  it('shows nothing to a non-member, and reads no check-ins', () => {
    const { checkins } = renderCard({ access: ADMIN })
    expect(screen.queryByRole('heading', { name: 'This week' })).not.toBeInTheDocument()
    expect(checkins.listDailyCheckins).not.toHaveBeenCalled()
  })

  it('counts the caller own days for this week', async () => {
    renderCard({
      daily: [
        { id: 'a', day: dayAt(0), sleepHours: 7, workout: null, stepsK: 8 },
        { id: 'b', day: dayAt(1), sleepHours: 6.9, workout: true, stepsK: 8.5 },
      ],
      workoutDays: [dayAt(3)],
    })
    await screen.findByRole('heading', { name: 'This week' })
    const sleep = (await screen.findByText('Sleep', { selector: 'span' })).closest('li')
    const workout = (await screen.findByText('Workout', { selector: 'span' })).closest('li')
    if (!sleep || !workout) throw new Error('target rows not rendered')
    expect(within(sleep).getByText('1 of 7 days')).toBeInTheDocument()
    expect(within(workout).getByText('2 of 3 days')).toBeInTheDocument()
  })

  it('says so when nothing is logged this week yet', async () => {
    renderCard()
    expect(await screen.findByText('No check-ins saved this week yet.')).toBeInTheDocument()
  })

  it('shows the error with a retry when the check-ins cannot be read', async () => {
    const checkins = fakeCheckinService({ daily: [], workoutDays: [], body: [] })
    vi.mocked(checkins.listDailyCheckins).mockRejectedValueOnce(
      new AppError('network', { message: 'Offline.' }),
    )
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={queryClient}
        accessService={fakeAccessService(MEMBER)}
      >
        <CheckinServiceContext value={checkins}>
          <ThisWeekCard />
        </CheckinServiceContext>
      </TestProviders>,
    )
    expect(await screen.findByText('Offline.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })
})
