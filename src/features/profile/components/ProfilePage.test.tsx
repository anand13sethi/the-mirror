import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeNotificationService } from '@/test/fake-notification-service'
import { fakeProfileService } from '@/test/fake-profile-service'
import { TestProviders } from '@/test/TestProviders'
import { ProfileServiceContext } from '../hooks/profile-service-context'
import { ProfilePage } from './ProfilePage'

function renderPage(
  service = fakeProfileService(),
  notificationService = fakeNotificationService(),
) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      notificationService={notificationService}
    >
      <ProfileServiceContext value={service}>
        <ProfilePage />
      </ProfileServiceContext>
    </TestProviders>,
  )
  return { service, notificationService }
}

/** The display name field, once the profile has loaded. */
async function nameField() {
  return screen.findByRole('textbox', { name: 'Display name' })
}

describe('ProfilePage: display name', () => {
  it('shows the saved name', async () => {
    renderPage(fakeProfileService({ displayName: 'Dana' }))
    expect(await nameField()).toHaveValue('Dana')
  })

  it('saves the trimmed name for the signed-in person only', async () => {
    const { service } = renderPage()
    const user = userEvent.setup()
    const field = await nameField()
    await user.clear(field)
    await user.type(field, '  Dana Lee  ')
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Name saved.')
    expect(service.updateDisplayName).toHaveBeenCalledTimes(1)
    expect(service.updateDisplayName).toHaveBeenCalledWith(TEST_USER.id, 'Dana Lee')
  })

  it('will not save an empty name and says why', async () => {
    const { service } = renderPage()
    const user = userEvent.setup()
    const field = await nameField()
    await user.clear(field)
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    expect(await screen.findByText('Enter a display name.')).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(service.updateDisplayName).not.toHaveBeenCalled()
  })

  it('will not save a name over 40 characters', async () => {
    const { service } = renderPage()
    const user = userEvent.setup()
    const field = await nameField()
    await user.clear(field)
    await user.type(field, 'a'.repeat(41))
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    expect(await screen.findByText('Use 40 characters or fewer.')).toBeInTheDocument()
    expect(service.updateDisplayName).not.toHaveBeenCalled()
  })

  it('shows a clear message when the database rejects the name', async () => {
    const service = fakeProfileService()
    const message = 'Use 1 to 40 characters, with no blank space at the start or end.'
    service.updateDisplayName.mockRejectedValueOnce(new AppError('validation', { message }))
    renderPage(service)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Save name' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows safe text, not the server text, when saving fails for another reason', async () => {
    const service = fakeProfileService()
    service.updateDisplayName.mockRejectedValueOnce(new Error('secret server detail'))
    renderPage(service)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Save name' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(document.body).not.toHaveTextContent('secret server detail')
  })

  it('shows a safe message and a retry when the name cannot be loaded', async () => {
    const service = fakeProfileService()
    service.getProfile.mockRejectedValueOnce(new AppError('network'))
    renderPage(service)
    expect(await screen.findByText(/reach the server/)).toBeInTheDocument()
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await nameField()).toHaveValue('Dana')
  })
})

describe('ProfilePage: preferences, privacy and sign-out', () => {
  it('shows the two preferences on by default, and saves a change for the signed-in person', async () => {
    const { notificationService } = renderPage()
    await nameField()
    const activity = await screen.findByRole('switch', { name: 'Activity notifications' })
    const nudges = screen.getByRole('switch', { name: 'Accountability nudges' })
    expect(activity).toBeEnabled()
    expect(activity).toBeChecked()
    expect(nudges).toBeChecked()
    expect(screen.getByText('Group posts and milestones')).toBeInTheDocument()
    expect(screen.getByText('Reminders for your commitments')).toBeInTheDocument()
    expect(screen.queryByText('Notifications are coming soon')).not.toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(nudges)
    expect(await screen.findByText('Preferences saved.')).toBeInTheDocument()
    expect(notificationService.savePreferences).toHaveBeenCalledWith(TEST_USER.id, {
      activity: true,
      nudges: false,
    })
  })

  it('shows the privacy line', async () => {
    renderPage()
    await nameField()
    expect(
      screen.getByText(
        'Your email and private account details are never displayed to group members.',
      ),
    ).toBeInTheDocument()
  })

  it('has a sign-out button and says what it does', async () => {
    renderPage()
    await nameField()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
    expect(screen.getByText('Sign out ends the session on this device.')).toBeInTheDocument()
  })

  it('never shows the email anywhere on the page', async () => {
    renderPage()
    expect(await nameField()).toHaveValue('Dana')
    expect(document.body.textContent).not.toContain(TEST_USER.email)
    expect(document.body.textContent).not.toContain('@')
  })

  it('has no roast frequency setting', async () => {
    renderPage()
    await nameField()
    expect(screen.queryByText(/roast/i)).not.toBeInTheDocument()
  })
})
