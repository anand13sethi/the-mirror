import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import {
  CheckinServiceContext,
  istDay,
  istWeekStart,
  type BodyCheckin,
  type DailyCheckin,
} from '@/features/checkins'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { fakeProgressService } from '@/test/fake-progress-service'
import { TestProviders } from '@/test/TestProviders'
import type { Goal } from '../types'
import { GoalSection } from './GoalSection'

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }))

const PINNED_NOW = new Date('2026-12-15T10:00:00+05:30')
const TODAY = istDay(PINNED_NOW)
const WEEK_START = istWeekStart(TODAY)

function renderGoals({
  progress = fakeProgressService(),
  daily = [],
  body = [],
}: {
  progress?: ReturnType<typeof fakeProgressService>
  daily?: DailyCheckin[]
  body?: BodyCheckin[]
} = {}) {
  render(
    <MemoryRouter>
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        progressService={progress}
      >
        <CheckinServiceContext value={fakeCheckinService({ daily, body })}>
          <GoalSection />
        </CheckinServiceContext>
      </TestProviders>
    </MemoryRouter>,
  )
  return progress
}

const habitGoal: Goal = {
  kind: 'workout_days',
  target: 3,
  startsOn: WEEK_START,
  endsOn: '2027-01-12',
}

const day = (offset: number, overrides: Partial<DailyCheckin> = {}): DailyCheckin => {
  const date = new Date(`${WEEK_START}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  const iso = date.toISOString().slice(0, 10)
  return { id: `d-${iso}`, day: iso, sleepHours: 7, workout: true, stepsK: 8, ...overrides }
}

beforeEach(() => {
  vi.setSystemTime(PINNED_NOW)
  vi.mocked(toast).mockClear()
})

describe('GoalSection: setting a goal', () => {
  it('invites a first goal, and says weight goals are only yours', async () => {
    renderGoals()
    expect(await screen.findByRole('button', { name: 'Set a goal' })).toBeInTheDocument()
    expect(screen.getByText(/Weight goals are only yours/)).toBeInTheDocument()
    expect(screen.getByText('No one else has set a goal yet.')).toBeInTheDocument()
  })

  it('saves a habit goal with the chosen days a week and the suggested end date', async () => {
    const progress = renderGoals()
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }))
    const sheet = await screen.findByRole('dialog', { name: 'Set a goal' })
    expect(within(sheet).getByText(/The circle can see this goal and its end date/)).toBeVisible()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Sleep nights' }))
    await userEvent.click(within(sheet).getByRole('button', { name: '5' }))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save goal' }))
    await waitFor(() => expect(progress.saveGoal).toHaveBeenCalledTimes(1))
    expect(progress.saveGoal).toHaveBeenCalledWith({
      userId: TEST_USER.id,
      kind: 'sleep_nights',
      target: 5,
      endsOn: '2027-01-12',
    })
    expect(await screen.findByText('Sleep 7 hours or more on 5 nights a week')).toBeInTheDocument()
  })

  it('saves a weight goal and marks it private', async () => {
    const progress = renderGoals()
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }))
    const sheet = await screen.findByRole('dialog', { name: 'Set a goal' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Weight' }))
    expect(within(sheet).getByText(/only you|private/i)).toBeVisible()
    await userEvent.type(within(sheet).getByLabelText('Target weight (kg)'), '76,5')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save goal' }))
    await waitFor(() =>
      expect(progress.saveGoal).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'weight_kg', target: 76.5 }),
      ),
    )
    expect(await screen.findByText('Private')).toBeInTheDocument()
  })

  it('says what is wrong, and saves nothing, for a weight that cannot be right', async () => {
    const progress = renderGoals()
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }))
    const sheet = await screen.findByRole('dialog', { name: 'Set a goal' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Weight' }))
    await userEvent.type(within(sheet).getByLabelText('Target weight (kg)'), '5')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save goal' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Use a weight between')
    expect(progress.saveGoal).not.toHaveBeenCalled()
  })

  it('shows the refusal in the form and keeps it open', async () => {
    const progress = fakeProgressService()
    progress.saveGoal.mockRejectedValue(
      new AppError('validation', { message: 'That goal could not be saved. Check the target.' }),
    )
    renderGoals({ progress })
    await userEvent.click(await screen.findByRole('button', { name: 'Set a goal' }))
    const sheet = await screen.findByRole('dialog', { name: 'Set a goal' })
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save goal' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      'That goal could not be saved',
    )
    expect(screen.getByRole('dialog', { name: 'Set a goal' })).toBeInTheDocument()
  })
})

describe('GoalSection: progress on a goal', () => {
  it('counts this week’s days against a habit goal, from the person’s own check-ins', async () => {
    renderGoals({
      progress: fakeProgressService({ goal: habitGoal }),
      daily: [day(0), day(1, { workout: false })],
    })
    expect(await screen.findByText('Work out on 3 days a week')).toBeInTheDocument()
    expect(screen.getByText('Through 12 Jan')).toBeInTheDocument()
    expect(await screen.findByText(/of 3 this week so far/)).toBeInTheDocument()
    expect(screen.getByText(/2 to go/)).toBeInTheDocument()
    expect(screen.queryByText('Private')).not.toBeInTheDocument()
  })

  it('describes a weight goal in plain, neutral words and marks it private', async () => {
    renderGoals({
      progress: fakeProgressService({
        goal: { kind: 'weight_kg', target: 76, startsOn: WEEK_START, endsOn: '2027-01-12' },
      }),
      body: [
        {
          id: 'b0',
          weekStart: addWeeks(-3),
          isJoin: true,
          weightKg: 80,
          waistCm: null,
          bodyFatPct: null,
        },
        {
          id: 'b1',
          weekStart: WEEK_START,
          isJoin: false,
          weightKg: 78,
          waistCm: null,
          bodyFatPct: null,
        },
      ],
    })
    expect(await screen.findByText('Reach 76 kg')).toBeInTheDocument()
    expect(await screen.findByText('78 kg')).toBeInTheDocument()
    expect(screen.getByText('Private')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\b(better|worse|great job)\b/i)
  })

  it('removes the goal', async () => {
    const progress = renderGoals({ progress: fakeProgressService({ goal: habitGoal }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(progress.deleteGoal).toHaveBeenCalledWith(TEST_USER.id))
    expect(await screen.findByRole('button', { name: 'Set a goal' })).toBeInTheDocument()
  })

  it('changes the goal and says it starts again from today', async () => {
    renderGoals({ progress: fakeProgressService({ goal: habitGoal }) })
    await userEvent.click(await screen.findByRole('button', { name: 'Change' }))
    const sheet = await screen.findByRole('dialog', { name: 'Change your goal' })
    expect(within(sheet).getByText(/starts counting again from today/)).toBeVisible()
  })
})

describe('GoalSection: goals in the circle', () => {
  it('lists other members’ habit goals as sentences with a display name, and no numbers', async () => {
    renderGoals({
      progress: fakeProgressService({
        circleGoals: [
          {
            userId: 'u-bea',
            displayName: 'Bea',
            kind: 'step_days',
            target: 4,
            endsOn: '2027-01-05',
          },
        ],
      }),
    })
    const list = await screen.findByRole('heading', { level: 2, name: 'Goals in the circle' })
    const card = list.closest('section') as HTMLElement
    expect(await within(card).findByText('Bea')).toBeInTheDocument()
    expect(within(card).getByText(/Reach 8K steps on 4 days a week/)).toBeInTheDocument()
    expect(within(card).getByText(/Through 5 Jan/)).toBeInTheDocument()
    expect(card.textContent).not.toMatch(/\bkg\b/)
  })

  it('shows a safe message with a retry when the list cannot be read', async () => {
    const progress = fakeProgressService()
    progress.listCircleGoals.mockRejectedValueOnce(new AppError('network'))
    renderGoals({ progress })
    const retry = await screen.findByRole('button', { name: 'Try again' })
    await userEvent.click(retry)
    expect(await screen.findByText('No one else has set a goal yet.')).toBeInTheDocument()
  })
})

function addWeeks(count: number): string {
  const date = new Date(`${WEEK_START}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count * 7)
  return date.toISOString().slice(0, 10)
}
