import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { TestProviders } from '@/test/TestProviders'
import { CheckinServiceContext } from '../hooks/checkin-service-context'
import { istDay, istWeekStart } from '../ist'
import { BodyCheckinForm } from './BodyCheckinForm'

function renderForm(isJoin: boolean) {
  const service = fakeCheckinService()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <TestProviders service={new FakeAuthService(TEST_USER)} queryClient={queryClient}>
      <CheckinServiceContext value={service}>
        <BodyCheckinForm isJoin={isJoin} />
      </CheckinServiceContext>
    </TestProviders>,
  )
  return service
}

async function ready() {
  await act(async () => {
    await Promise.resolve()
  })
}

describe('BodyCheckinForm', () => {
  it('rejects a weight outside the allowed range and does not save', async () => {
    const service = renderForm(false)
    await ready()
    await userEvent.type(screen.getByLabelText('Weight (kg)'), '19')
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly check-in' }))
    expect(await screen.findByText('Weight must be from 20 to 400.')).toBeInTheDocument()
    expect(service.saveBodyCheckin).not.toHaveBeenCalled()
  })

  it('saves blanks as null for the current IST week, as the weekly entry', async () => {
    const service = renderForm(false)
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly check-in' }))
    await waitFor(() =>
      expect(service.saveBodyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        weekStart: istWeekStart(istDay()),
        isJoin: false,
        weightKg: null,
        waistCm: null,
        bodyFatPct: null,
      }),
    )
  })

  it('saves the baseline as a join entry, with the same week rule', async () => {
    const service = renderForm(true)
    await ready()
    await userEvent.type(screen.getByLabelText('Weight (kg)'), '80.5')
    await userEvent.type(screen.getByLabelText('Body fat (%)'), '18.2')
    await userEvent.click(screen.getByRole('button', { name: 'Save baseline' }))
    await waitFor(() =>
      expect(service.saveBodyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        weekStart: istWeekStart(istDay()),
        isJoin: true,
        weightKg: 80.5,
        waistCm: null,
        bodyFatPct: 18.2,
      }),
    )
  })
})
