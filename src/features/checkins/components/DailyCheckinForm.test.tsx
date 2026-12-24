import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'
import { AppError } from '@/lib/errors'
import { CheckinServiceContext } from '../hooks/checkin-service-context'
import { DailyCheckinForm } from './DailyCheckinForm'

// 10:00 UTC is 15:30 in India: the check-in window is open and the IST day is 15 December.
const OPEN_AT = new Date('2026-12-15T10:00:00Z')
const DAY = '2026-12-15'

function renderForm({
  prefillWorkout = false,
  onSaved,
}: { prefillWorkout?: boolean; onSaved?: () => void } = {}) {
  const service = fakeCheckinService()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <TestProviders service={new FakeAuthService(TEST_USER)} queryClient={queryClient}>
      <CheckinServiceContext value={service}>
        <DailyCheckinForm prefillWorkout={prefillWorkout} onSaved={onSaved} />
      </CheckinServiceContext>
    </TestProviders>,
  )
  return service
}

// The form reads the signed-in user, which arrives on the next tick, as in the app.
async function ready() {
  await act(async () => {
    await Promise.resolve()
  })
}

const sleepField = () => screen.getByLabelText('Sleep last night (hours)')
const stepsField = () => screen.getByLabelText('Steps (thousands)')

// Saving takes two steps: a look at what will be saved, then the save itself.
async function review() {
  await userEvent.click(screen.getByRole('button', { name: 'Review check-in' }))
}
async function reviewAndSave() {
  await review()
  await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('DailyCheckinForm', () => {
  // Only the clock is faked, so user events and promises keep running.
  function at(now: Date) {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(now)
  }

  it('starts blank, with no workout answer chosen', async () => {
    renderForm()
    await ready()
    expect(sleepField()).toHaveValue(null)
    expect(stepsField()).toHaveValue(null)
    expect(screen.getByRole('radio', { name: 'Yes' })).not.toBeChecked()
    expect(screen.getByRole('radio', { name: 'No' })).not.toBeChecked()
  })

  it('pre-fills workout as yes when a workout post exists today, and says so', async () => {
    renderForm({ prefillWorkout: true })
    await ready()
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked()
    expect(screen.getByText(/Filled in from your workout post today/)).toBeInTheDocument()
  })

  it('rejects sleep above 99.99 and does not save', async () => {
    const service = renderForm()
    await ready()
    await userEvent.type(sleepField(), '100')
    await review()
    expect(await screen.findByText('Sleep hours must be from 0 to 99.99.')).toBeInTheDocument()
    expect(sleepField()).toHaveAttribute('aria-invalid', 'true')
    expect(service.saveDailyCheckin).not.toHaveBeenCalled()
  })

  it('allows at most two decimals for sleep and one for steps', async () => {
    renderForm()
    await ready()
    await userEvent.type(sleepField(), '7.123')
    await userEvent.type(stepsField(), '8.25')
    await review()
    expect(
      await screen.findByText('Sleep hours can have at most 2 decimal places.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Steps (thousands) can have at most 1 decimal place.'),
    ).toBeInTheDocument()
  })

  it('saves a fully blank check-in with nulls, never zeros', async () => {
    at(OPEN_AT)
    const service = renderForm()
    await ready()
    await reviewAndSave()
    await waitFor(() =>
      expect(service.saveDailyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        day: DAY,
        sleepHours: null,
        workout: null,
        stepsK: null,
      }),
    )
  })

  it('tells its parent once it has saved, so a sheet can close', async () => {
    const onSaved = vi.fn()
    renderForm({ onSaved })
    await ready()
    await userEvent.type(sleepField(), '7.5')
    await reviewAndSave()
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ sleepHours: 7.5 }))
  })

  it('does not tell its parent when the save fails', async () => {
    const onSaved = vi.fn()
    const service = renderForm({ onSaved })
    service.saveDailyCheckin.mockRejectedValueOnce(new AppError('network'))
    await ready()
    await reviewAndSave()
    await screen.findByRole('alert')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('saves the typed values, with the IST day at the moment of saving', async () => {
    at(OPEN_AT)
    const service = renderForm()
    await ready()
    await userEvent.type(sleepField(), '6.9')
    await userEvent.click(screen.getByRole('radio', { name: 'No' }))
    await userEvent.type(stepsField(), '8')
    await reviewAndSave()
    await waitFor(() =>
      expect(service.saveDailyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        day: DAY,
        sleepHours: 6.9,
        workout: false,
        stepsK: 8,
      }),
    )
  })

  it('cannot be saved twice: a second press while saving is ignored', async () => {
    const service = renderForm()
    await ready()
    let finish: () => void = () => undefined
    service.saveDailyCheckin.mockImplementationOnce(
      (input) =>
        new Promise((resolve) => {
          finish = () =>
            resolve({
              id: 'daily-1',
              day: input.day,
              sleepHours: null,
              workout: null,
              stepsK: null,
            })
        }),
    )
    await reviewAndSave()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled())
    await userEvent.click(screen.getByRole('button', { name: 'Saving…' }))
    expect(service.saveDailyCheckin).toHaveBeenCalledTimes(1)
    act(() => finish())
  })

  it('shows the neutral already-saved message when the database refuses a second save', async () => {
    const service = renderForm()
    await ready()
    service.saveDailyCheckin.mockRejectedValueOnce(
      new AppError('validation', { message: "You've already saved today's check-in." }),
    )
    await reviewAndSave()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "You've already saved today's check-in.",
    )
  })

  it('shows a safe message, never the raw server text, when saving fails', async () => {
    const service = renderForm()
    await ready()
    service.saveDailyCheckin.mockRejectedValueOnce(
      new Error('duplicate key value violates unique constraint "daily_checkins_user_id_day_key"'),
    )
    await reviewAndSave()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(alert).not.toHaveTextContent(/duplicate|constraint|daily_checkins/)
  })

  it('says it cannot be edited once saved, and shows no email', async () => {
    renderForm()
    await ready()
    expect(screen.getByText(/cannot be edited once saved/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('@')
  })

  it('shows what will be saved before saving, and Back returns to the form with the values kept', async () => {
    const service = renderForm()
    await ready()
    await userEvent.type(sleepField(), '7.5')
    await userEvent.click(screen.getByRole('radio', { name: 'Yes' }))
    await review()
    expect(
      screen.getByText(
        'Sleep 7.5h · Worked out · Steps not logged (counts as a miss). Save for good?',
      ),
    ).toBeInTheDocument()
    expect(service.saveDailyCheckin).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(sleepField()).toHaveValue(7.5)
    expect(screen.getByRole('radio', { name: 'Yes' })).toBeChecked()
    expect(service.saveDailyCheckin).not.toHaveBeenCalled()
  })

  it('moves focus to the review, so a screen reader hears it', async () => {
    renderForm()
    await ready()
    await review()
    await waitFor(() =>
      expect(screen.getByRole('group', { name: 'Review your check-in' })).toHaveFocus(),
    )
  })

  it('warns gently about more than 14 hours of sleep, on the form and in the review, and still saves it', async () => {
    const service = renderForm()
    await ready()
    await userEvent.type(sleepField(), '15')
    expect(screen.getByText('That is over 14 hours. Is it right?')).toBeInTheDocument()
    await review()
    expect(screen.getByText(/15 hours of sleep is a lot/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(service.saveDailyCheckin).toHaveBeenCalledWith(
        expect.objectContaining({ sleepHours: 15 }),
      ),
    )
  })

  it('reads steps of 1000 or more as a raw count and offers thousands instead of an error', async () => {
    const service = renderForm()
    await ready()
    await userEvent.type(stepsField(), '8500')
    expect(screen.getByText('8500 → 8.5K?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Use 8.5K' }))
    expect(stepsField()).toHaveValue(8.5)
    expect(screen.queryByText('8500 → 8.5K?')).not.toBeInTheDocument()

    await userEvent.clear(stepsField())
    await userEvent.type(stepsField(), '8500')
    await reviewAndSave()
    await waitFor(() =>
      expect(service.saveDailyCheckin).toHaveBeenCalledWith(
        expect.objectContaining({ stepsK: 8.5 }),
      ),
    )
  })

  it('still rejects steps from 1 to 999 that are neither thousands nor a count', async () => {
    renderForm()
    await ready()
    await userEvent.type(stepsField(), '500')
    await review()
    expect(await screen.findByText('Steps (thousands) must be from 0 to 100.')).toBeInTheDocument()
  })

  it('cannot be saved while offline, and says so', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const service = renderForm()
    await ready()
    await review()
    expect(screen.getByRole('status')).toHaveTextContent('You are offline')
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(service.saveDailyCheckin).not.toHaveBeenCalled()
  })

  it('saves for the IST day it is at the moment of saving, not the day the form opened', async () => {
    // 18:25 UTC on 15 December is 23:55 on the 15th... one minute earlier is still 23:54.
    at(new Date('2026-12-15T18:24:00Z'))
    const service = renderForm()
    await ready()
    await review()
    // The form was opened on the 15th; the save happens after IST midnight.
    at(new Date('2026-12-15T18:31:00Z'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(service.saveDailyCheckin).toHaveBeenCalledTimes(1))
    expect(service.saveDailyCheckin.mock.calls[0]?.[0].day).toBe('2026-12-16')
  })

  it("refuses to save from 23:55 IST, and says today's check-in closed", async () => {
    at(new Date('2026-12-15T18:24:00Z'))
    const service = renderForm()
    await ready()
    await review()
    at(new Date('2026-12-15T18:25:00Z'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Today's check-in closed at 11:55 PM.",
    )
    expect(service.saveDailyCheckin).not.toHaveBeenCalled()
  })

  it('shows what the database says when it refuses a save after the cut-off', async () => {
    const service = renderForm()
    await ready()
    service.saveDailyCheckin.mockRejectedValueOnce(
      new AppError('validation', { message: "Today's check-in closed at 11:55 PM." }),
    )
    await reviewAndSave()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Today's check-in closed at 11:55 PM.",
    )
  })
})
