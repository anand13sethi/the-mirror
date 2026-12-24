import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { TestProviders } from '@/test/TestProviders'
import { CheckinServiceContext } from '../hooks/checkin-service-context'
import { addDays, istDay, istWeekStart } from '../ist'
import type { DailyCheckin } from '../types'
import { savedSummary, weekdayName } from '../card-text'
import { CheckinCard } from './CheckinCard'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

// A Tuesday evening, so "yesterday" (Monday) is inside the same week.
const NOW = new Date('2026-12-15T20:00:00+05:30')
const TODAY = istDay(NOW)
const WEEK_START = istWeekStart(TODAY)

function renderCard({
  daily = [] as DailyCheckin[],
  workoutDays = [] as string[],
  access = MEMBER,
  ...props
}: { daily?: DailyCheckin[]; workoutDays?: string[]; access?: typeof MEMBER } & ComponentProps<
  typeof CheckinCard
> = {}) {
  const service = fakeCheckinService({ daily, workoutDays })
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={fakeAccessService(access)}
    >
      <CheckinServiceContext value={service}>
        <CheckinCard {...props} />
      </CheckinServiceContext>
    </TestProviders>,
  )
  return service
}

const MONDAY_ROW: DailyCheckin = {
  id: 'mon',
  day: addDays(TODAY, -1),
  sleepHours: 7,
  workout: true,
  stepsK: 9,
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  toast.mockClear()
})

afterEach(() => vi.useRealTimers())

describe('CheckinCard', () => {
  it('invites tonight’s check-in with one button, and says what it covers', async () => {
    renderCard({ daily: [MONDAY_ROW] })
    expect(await screen.findByRole('heading', { level: 2, name: 'Close the loop.' })).toBeVisible()
    expect(screen.getByText('Due by 11:55 PM IST · reminder at 11 PM')).toBeInTheDocument()
    expect(screen.getByText('Sleep, workout and steps. One save a day.')).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Check in' })).toBeInTheDocument()
  })

  it('says plainly that yesterday was not logged, without offering to fill it in', async () => {
    renderCard()
    expect(
      await screen.findByText('Yesterday was not logged. Today still counts.'),
    ).toBeInTheDocument()
    // The database accepts today only, so there is no way to log a past day from here.
    expect(screen.getAllByRole('button')).toHaveLength(1)
  })

  it('opens the real form in a sheet, and closes it once saved, with a calm toast', async () => {
    const service = renderCard({ daily: [MONDAY_ROW] })
    const offered = vi.fn()
    window.addEventListener('themirror:push-prompt-offer', offered)
    await userEvent.click(await screen.findByRole('button', { name: 'Check in' }))
    const dialog = await screen.findByRole('dialog', { name: 'Check in' })
    expect(dialog).toHaveTextContent('Tuesday 15 December')

    // The form is fetched when the sheet first opens.
    await userEvent.type(await screen.findByLabelText('Sleep last night (hours)'), '7.5')
    await userEvent.click(screen.getByRole('radio', { name: 'Yes' }))
    await userEvent.type(screen.getByLabelText('Steps (thousands)'), '9')
    await userEvent.click(screen.getByRole('button', { name: 'Review check-in' }))
    expect(screen.getByText(/Sleep 7.5h · Worked out · 9K steps/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(service.saveDailyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        day: TODAY,
        sleepHours: 7.5,
        workout: true,
        stepsK: 9,
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(toast).toHaveBeenCalledWith('Logged for Tuesday.')
    // A saved check-in asks the Home card to offer phone notifications once more (if dismissed).
    expect(offered).toHaveBeenCalledTimes(1)
    window.removeEventListener('themirror:push-prompt-offer', offered)
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Logged for Tuesday.' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Sleep 7.5h · Worked out · 9K steps')).toBeInTheDocument()
    // Done is done: no button left to press, so it cannot be saved twice.
    expect(screen.queryByRole('button', { name: 'Check in' })).not.toBeInTheDocument()
  })

  it('shows a day that is already logged as logged, with what was saved', async () => {
    renderCard({
      daily: [{ id: 'today', day: TODAY, sleepHours: null, workout: false, stepsK: 3 }],
    })
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Logged for Tuesday.' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Logged for today')).toBeInTheDocument()
    // A blank is said to be not logged; it is never shown as a zero.
    expect(screen.getByText('Sleep not logged · No workout · 3K steps')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('closes the sheet with Escape, saves nothing, and gives focus back to the button', async () => {
    const service = renderCard({ daily: [MONDAY_ROW] })
    const button = await screen.findByRole('button', { name: 'Check in' })
    await userEvent.click(button)
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(service.saveDailyCheckin).not.toHaveBeenCalled()
    await waitFor(() => expect(button).toHaveFocus())
  })

  it('pre-fills the workout from a workout post made today', async () => {
    renderCard({ daily: [MONDAY_ROW], workoutDays: [TODAY] })
    await userEvent.click(await screen.findByRole('button', { name: 'Check in' }))
    expect(await screen.findByRole('radio', { name: 'Yes' })).toBeChecked()
  })

  it('renders nothing for someone who is not a member, and reads nothing', async () => {
    const service = renderCard({ access: NON_MEMBER })
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(service.listDailyCheckins).not.toHaveBeenCalled()
  })
})

describe('CheckinCard around the cut-off and deep links', () => {
  it('is still open at 11:54 PM IST', async () => {
    vi.setSystemTime(new Date('2026-12-15T23:54:00+05:30'))
    renderCard({ daily: [MONDAY_ROW] })
    expect(await screen.findByRole('button', { name: 'Check in' })).toBeInTheDocument()
  })

  it('closes at 11:55 PM IST: it says so, and offers no button and no form', async () => {
    vi.setSystemTime(new Date('2026-12-15T23:55:00+05:30'))
    renderCard({ daily: [MONDAY_ROW] })
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Closed for today.' }),
    ).toBeVisible()
    expect(screen.getByText('Closed · 11:55 PM IST')).toBeInTheDocument()
    expect(
      screen.getByText("Today's check-in closed at 11:55 PM. Tomorrow starts clean."),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('still shows a check-in saved before the cut-off as logged, after it', async () => {
    vi.setSystemTime(new Date('2026-12-15T23:57:00+05:30'))
    renderCard({
      daily: [{ id: 'today', day: TODAY, sleepHours: 7, workout: true, stepsK: 8 }],
    })
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Logged for Tuesday.' }),
    ).toBeInTheDocument()
  })

  it('starts a new day at midnight: open again, with nothing saved for it', async () => {
    vi.setSystemTime(new Date('2026-12-16T00:00:00+05:30'))
    renderCard({
      daily: [{ id: 'old', day: TODAY, sleepHours: 7, workout: true, stepsK: 8 }],
    })
    expect(await screen.findByRole('heading', { level: 2, name: 'Close the loop.' })).toBeVisible()
  })

  it('opens the sheet for a link, once, and says it was handled', async () => {
    const onOpenHandled = vi.fn()
    renderCard({ daily: [MONDAY_ROW], openRequested: true, onOpenHandled })
    expect(await screen.findByRole('dialog', { name: 'Check in' })).toBeInTheDocument()
    await waitFor(() => expect(onOpenHandled).toHaveBeenCalled())
  })

  it('does not open for a link when today is already saved, but says it was handled', async () => {
    const onOpenHandled = vi.fn()
    renderCard({
      daily: [{ id: 'today', day: TODAY, sleepHours: 7, workout: true, stepsK: 8 }],
      openRequested: true,
      onOpenHandled,
    })
    await screen.findByRole('heading', { level: 2, name: 'Logged for Tuesday.' })
    await waitFor(() => expect(onOpenHandled).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not open for a link once the check-in has closed', async () => {
    vi.setSystemTime(new Date('2026-12-15T23:56:00+05:30'))
    const onOpenHandled = vi.fn()
    renderCard({ daily: [MONDAY_ROW], openRequested: true, onOpenHandled })
    await screen.findByRole('heading', { level: 2, name: 'Closed for today.' })
    await waitFor(() => expect(onOpenHandled).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does nothing harmful for a link when the person is not a member', async () => {
    const onOpenHandled = vi.fn()
    renderCard({ access: NON_MEMBER, openRequested: true, onOpenHandled })
    await waitFor(() => expect(onOpenHandled).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('tells its caller after a save, so the live standings can be read again', async () => {
    const onSaved = vi.fn()
    renderCard({ daily: [MONDAY_ROW], onSaved })
    await userEvent.click(await screen.findByRole('button', { name: 'Check in' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Review check-in' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  })
})

describe('helpers', () => {
  it('names the weekday of a day, whatever the time zone', () => {
    expect(weekdayName('2026-12-15')).toBe('Tuesday')
    expect(WEEK_START).toBe('2026-12-14')
  })

  it('says what was logged in words', () => {
    expect(
      savedSummary({ id: 'x', day: TODAY, sleepHours: 0, workout: null, stepsK: null }),
    ).toEqual(['Sleep 0h', 'Workout not logged', 'Steps not logged'])
  })
})
