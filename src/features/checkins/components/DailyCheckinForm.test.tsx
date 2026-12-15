import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'
import { AppError } from '@/lib/errors'
import { CheckinServiceContext } from '../hooks/checkin-service-context'
import { DailyCheckinForm } from './DailyCheckinForm'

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
        <DailyCheckinForm day={DAY} prefillWorkout={prefillWorkout} onSaved={onSaved} />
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

describe('DailyCheckinForm', () => {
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
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
    expect(await screen.findByText('Sleep hours must be from 0 to 99.99.')).toBeInTheDocument()
    expect(sleepField()).toHaveAttribute('aria-invalid', 'true')
    expect(service.saveDailyCheckin).not.toHaveBeenCalled()
  })

  it('allows at most two decimals for sleep and one for steps', async () => {
    renderForm()
    await ready()
    await userEvent.type(sleepField(), '7.123')
    await userEvent.type(stepsField(), '8.25')
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
    expect(
      await screen.findByText('Sleep hours can have at most 2 decimal places.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Steps (thousands) can have at most 1 decimal place.'),
    ).toBeInTheDocument()
  })

  it('saves a fully blank check-in with nulls, never zeros', async () => {
    const service = renderForm()
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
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
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ sleepHours: 7.5 }))
  })

  it('does not tell its parent when the save fails', async () => {
    const onSaved = vi.fn()
    const service = renderForm({ onSaved })
    service.saveDailyCheckin.mockRejectedValueOnce(new AppError('network'))
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
    await screen.findByRole('alert')
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('saves the typed values, with the day it was given', async () => {
    const service = renderForm()
    await ready()
    await userEvent.type(sleepField(), '6.9')
    await userEvent.click(screen.getByRole('radio', { name: 'No' }))
    await userEvent.type(stepsField(), '8')
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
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
    const button = screen.getByRole('button', { name: 'Save check-in' })
    await userEvent.click(button)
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
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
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
    await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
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
})
