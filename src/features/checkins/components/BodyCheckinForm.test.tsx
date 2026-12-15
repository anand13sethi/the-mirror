import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { TestProviders } from '@/test/TestProviders'
import { CheckinServiceContext } from '../hooks/checkin-service-context'
import { istDay, istWeekStart } from '../ist'
import { BodyCheckinForm } from './BodyCheckinForm'

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

function renderForm(isJoin: boolean, props: { onSaved?: () => void; onCancel?: () => void } = {}) {
  const service = fakeCheckinService()
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <TestProviders service={new FakeAuthService(TEST_USER)} queryClient={queryClient}>
      <CheckinServiceContext value={service}>
        <BodyCheckinForm isJoin={isJoin} {...props} />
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

  it('says a blank is "Not logged", and keeps the three body fields only', async () => {
    renderForm(false)
    await ready()
    for (const name of ['Weight (kg)', 'Waist (cm)', 'Body fat (%)']) {
      expect(screen.getByLabelText(name)).toHaveAttribute('placeholder', 'Not logged')
    }
    expect(screen.getAllByRole('spinbutton')).toHaveLength(3)
  })

  it('toasts once saved, and tells the caller', async () => {
    toast.mockClear()
    const onSaved = vi.fn()
    renderForm(false, { onSaved })
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly check-in' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(toast).toHaveBeenCalledWith('Saved. One less thing to negotiate with yourself.', {
      id: 'body-checkin-saved',
    })
  })

  it('shows a safe error, and no toast, when the save fails', async () => {
    toast.mockClear()
    const service = fakeCheckinService()
    service.saveBodyCheckin.mockRejectedValue(new Error('duplicate key at 10.0.0.1'))
    const onSaved = vi.fn()
    render(
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <CheckinServiceContext value={service}>
          <BodyCheckinForm isJoin={false} onSaved={onSaved} />
        </CheckinServiceContext>
      </TestProviders>,
    )
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly check-in' }))
    expect(await screen.findByRole('alert')).not.toHaveTextContent('10.0.0.1')
    expect(toast).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('offers Cancel only when asked to', async () => {
    const onCancel = vi.fn()
    renderForm(true, { onCancel })
    await ready()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
