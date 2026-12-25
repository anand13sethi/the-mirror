import { QueryClient } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeNotificationService } from '@/test/fake-notification-service'
import { TestProviders } from '@/test/TestProviders'
import { NotificationPreferencesForm } from './NotificationPreferencesForm'

function renderForm(
  service = fakeNotificationService(),
  { access = MEMBER }: { access?: typeof MEMBER } = {},
) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={fakeAccessService(access)}
      notificationService={service}
    >
      <NotificationPreferencesForm />
    </TestProviders>,
  )
  return { service }
}

const activitySwitch = () => screen.findByRole('switch', { name: 'Activity notifications' })
const nudgesSwitch = () => screen.findByRole('switch', { name: 'Accountability nudges' })

afterEach(() => {
  vi.useRealTimers()
})

describe('NotificationPreferencesForm', () => {
  it('hides "Preferences saved." after about three seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderForm()
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await user.click(await activitySwitch())
    expect(await screen.findByRole('status')).toHaveTextContent('Preferences saved.')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500)
    })
    expect(screen.getByRole('status')).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    // The switch keeps the value that was saved.
    expect(await activitySwitch()).not.toBeChecked()
  })

  it('shows both switches on by default, with their descriptions', async () => {
    renderForm()
    expect(await activitySwitch()).toBeChecked()
    expect(await nudgesSwitch()).toBeChecked()
  })

  it('says what each switch covers, and that both apply to phone notifications too', async () => {
    renderForm()
    const activity = await activitySwitch()
    const nudges = await nudgesSwitch()
    expect(activity).toHaveAccessibleDescription(
      /posts and check-ins.*reactions.*comments.*replies and mentions.*ratings.*membership votes.*weekly report/i,
    )
    expect(nudges).toHaveAccessibleDescription(
      /check-in and weigh-in reminders.*streak and comeback nudges.*pokes from friends/i,
    )
    expect(screen.getByText(/apply to phone notifications too/i)).toBeInTheDocument()
  })

  it('shows the saved values', async () => {
    renderForm(fakeNotificationService({ preferences: { activity: false, nudges: true } }))
    expect(await activitySwitch()).not.toBeChecked()
    expect(await nudgesSwitch()).toBeChecked()
  })

  it('saves both values for the signed-in person only, and says so', async () => {
    const { service } = renderForm()
    const user = userEvent.setup()
    await user.click(await activitySwitch())
    await waitFor(() =>
      expect(service.savePreferences).toHaveBeenCalledWith(TEST_USER.id, {
        activity: false,
        nudges: true,
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Preferences saved.')
    expect(await activitySwitch()).not.toBeChecked()
    expect(service.savePreferences).toHaveBeenCalledTimes(1)
  })

  it('keeps the other value when the second switch changes', async () => {
    const { service } = renderForm(
      fakeNotificationService({ preferences: { activity: false, nudges: true } }),
    )
    const user = userEvent.setup()
    await user.click(await nudgesSwitch())
    await waitFor(() =>
      expect(service.savePreferences).toHaveBeenCalledWith(TEST_USER.id, {
        activity: false,
        nudges: false,
      }),
    )
  })

  it('leaves the switch where it was, with a safe message, when saving fails', async () => {
    const service = fakeNotificationService()
    service.savePreferences.mockRejectedValueOnce(new Error('secret server detail'))
    renderForm(service)
    const user = userEvent.setup()
    await user.click(await nudgesSwitch())
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    )
    expect(document.body.textContent).not.toContain('secret server detail')
    expect(await nudgesSwitch()).toBeChecked()
  })

  it('shows a retry when the preferences cannot be loaded', async () => {
    const service = fakeNotificationService()
    service.getPreferences.mockRejectedValueOnce(new AppError('network'))
    renderForm(service)
    expect(await screen.findByText(/reach the server/)).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await activitySwitch()).toBeChecked()
  })

  it('is not shown to the admin, who is not a member, and reads nothing', async () => {
    const service = fakeNotificationService()
    renderForm(service, { access: ADMIN })
    await waitFor(() => expect(screen.queryByRole('switch')).not.toBeInTheDocument())
    expect(service.getPreferences).not.toHaveBeenCalled()
  })
})
