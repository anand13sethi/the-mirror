import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeMembershipService } from '@/test/fake-membership-service'
import { fakeNotificationService } from '@/test/fake-notification-service'
import { fakeProfileService } from '@/test/fake-profile-service'
import { TestProviders } from '@/test/TestProviders'
import { ProfileServiceContext } from '../hooks/profile-service-context'
import { ProfilePage } from './ProfilePage'

vi.mock('sonner', () => ({ toast: vi.fn() }))

function renderPage(
  service = fakeProfileService({ memberSince: '2026-10-05T09:00:00Z' }),
  access = MEMBER,
  path = '/profile',
) {
  const notificationService = fakeNotificationService()
  const membershipService = fakeMembershipService({
    waiting: [
      {
        id: 'w1',
        displayName: 'Neel',
        signedUpAt: '2026-12-15T13:10:00Z',
        hasPendingProposal: false,
      },
    ],
  })
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={fakeAccessService(access)}
      notificationService={notificationService}
      membershipService={membershipService}
    >
      <ProfileServiceContext value={service}>
        <MemoryRouter initialEntries={[path]}>
          <ProfilePage />
        </MemoryRouter>
      </ProfileServiceContext>
    </TestProviders>,
  )
  return { service, notificationService, membershipService }
}

const heading = () => screen.findByRole('heading', { level: 1, name: 'Dana' })

beforeEach(() => {
  vi.mocked(toast).mockClear()
})

describe('ProfilePage: the identity hero', () => {
  it('has the name as the one h1, with initials and no username', async () => {
    renderPage()
    expect(await heading()).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('img', { name: 'Dana' })).toHaveTextContent('D')
    expect(screen.getByText('Part of the circle.')).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/@/)
  })

  it('shows "Member since" in en-GB month and year when the date is known', async () => {
    renderPage()
    await heading()
    expect(screen.getByText('Member since October 2026')).toBeInTheDocument()
  })

  it('leaves the line out when there is no join date', async () => {
    renderPage(fakeProfileService({ memberSince: null }))
    await heading()
    expect(screen.queryByText(/Member since/)).not.toBeInTheDocument()
  })

  it('leaves the line out when the join date is not a date', async () => {
    renderPage(fakeProfileService({ memberSince: 'not-a-date' }))
    await heading()
    expect(screen.queryByText(/Member since/)).not.toBeInTheDocument()
  })

  it('shows a loading state under a "Profile" title, then a safe message and retry on failure', async () => {
    const service = fakeProfileService()
    service.getProfile.mockRejectedValueOnce(new AppError('network'))
    renderPage(service)
    expect(screen.getByRole('heading', { level: 1, name: 'Profile' })).toBeInTheDocument()
    expect(await screen.findByText(/reach the server/)).toBeInTheDocument()
    // Sign out is still there when the profile cannot be read.
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await heading()).toBeInTheDocument()
  })
})

describe('ProfilePage: edit profile', () => {
  async function openEditor() {
    const user = userEvent.setup()
    await heading()
    await user.click(screen.getByRole('button', { name: 'Edit profile' }))
    const sheet = await screen.findByRole('dialog', { name: 'Edit profile' })
    return { user, sheet }
  }

  it('opens a sheet with the display name field holding the saved name', async () => {
    renderPage()
    const { sheet } = await openEditor()
    expect(within(sheet).getByRole('textbox', { name: 'Display name' })).toHaveValue('Dana')
  })

  it('saves the trimmed name for the signed-in person, closes the sheet and toasts', async () => {
    const { service } = renderPage()
    const { user, sheet } = await openEditor()
    const field = within(sheet).getByRole('textbox', { name: 'Display name' })
    await user.clear(field)
    await user.type(field, '  Dana Lee  ')
    await user.click(within(sheet).getByRole('button', { name: 'Save name' }))
    expect(service.updateDisplayName).toHaveBeenCalledWith(TEST_USER.id, 'Dana Lee')
    await vi.waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit profile' })).not.toBeInTheDocument(),
    )
    expect(toast).toHaveBeenCalledWith('Saved. One less thing to negotiate with yourself.')
  })

  it('keeps the sheet open and says why when the database rejects the name', async () => {
    const service = fakeProfileService()
    const message = 'Use 1 to 40 characters, with no blank space at the start or end.'
    service.updateDisplayName.mockRejectedValueOnce(new AppError('validation', { message }))
    renderPage(service)
    const { user, sheet } = await openEditor()
    await user.click(within(sheet).getByRole('button', { name: 'Save name' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(message)
    expect(toast).not.toHaveBeenCalled()
  })

  it('shows safe text, not the server text, when saving fails for another reason', async () => {
    const service = fakeProfileService()
    service.updateDisplayName.mockRejectedValueOnce(new Error('secret server detail'))
    renderPage(service)
    const { user, sheet } = await openEditor()
    await user.click(within(sheet).getByRole('button', { name: 'Save name' }))
    const alert = await within(sheet).findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(document.body).not.toHaveTextContent('secret server detail')
  })

  it('closes on Escape and gives focus back to Edit profile', async () => {
    renderPage()
    const { user } = await openEditor()
    await user.keyboard('{Escape}')
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Edit profile' })).toHaveFocus()
  })
})

describe('ProfilePage: invite, account and privacy', () => {
  it('invites through the circle sheet', async () => {
    renderPage()
    await heading()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Invite someone good.' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Invitations still follow group approval: they sign up, the circle votes.'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Start an invite' }))
    const sheet = await screen.findByRole('dialog', { name: 'The circle' })
    expect(within(sheet).getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    expect(await within(sheet).findByText('Neel')).toBeInTheDocument()
  })

  it('says "Active member" for a member', async () => {
    renderPage()
    await heading()
    expect(await screen.findByText('Active member')).toBeInTheDocument()
  })

  it('says "Administrator" for the admin, who is not a member, and never "Ghost"', async () => {
    renderPage(undefined, ADMIN)
    await heading()
    expect(await screen.findByText('Administrator')).toBeInTheDocument()
    expect(screen.queryByText('Active member')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/ghost/i)
  })

  it('has a quiet sign-out button and the privacy line', async () => {
    renderPage()
    await heading()
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
    expect(
      screen.getByText('Your email and private account details are never shown to the group.'),
    ).toBeInTheDocument()
  })

  it('never shows the email anywhere on the page', async () => {
    renderPage()
    await heading()
    expect(document.body.textContent).not.toContain(TEST_USER.email)
    expect(document.body.textContent).not.toContain('@')
  })

  it('keeps the switches behind one Notifications button, and has no roast settings or Ghost wording', async () => {
    const { notificationService } = renderPage()
    await heading()
    expect(screen.getByRole('heading', { level: 2, name: 'Notifications' })).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByText(/roast/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/ghost/i)).not.toBeInTheDocument()
    expect(notificationService.getPreferences).not.toHaveBeenCalled()
  })

  it('opens the same notification settings the bell opens', async () => {
    const { notificationService } = renderPage()
    await heading()
    await userEvent.click(screen.getByRole('button', { name: 'Notification settings' }))
    const sheet = await screen.findByRole('dialog', { name: /notification/i })
    expect(await within(sheet).findAllByRole('switch')).toHaveLength(2)
    expect(notificationService.getPreferences).toHaveBeenCalled()
  })

  it('shows the Ghost no Notifications section and reads no preferences', async () => {
    const { notificationService } = renderPage(undefined, ADMIN)
    await heading()
    expect(screen.queryByRole('heading', { name: 'Notifications' })).not.toBeInTheDocument()
    expect(notificationService.getPreferences).not.toHaveBeenCalled()
  })

  it('opens the circle sheet when the address asks for it (a proposal or decision notification)', async () => {
    renderPage(undefined, MEMBER, '/profile?circle=1')
    expect(await screen.findByRole('dialog', { name: 'The circle' })).toBeInTheDocument()
  })
})

describe('ProfilePage: goal and export', () => {
  it('gives a member their goal, the circle’s goals and the data export', async () => {
    renderPage()
    await heading()
    expect(await screen.findByRole('heading', { level: 2, name: 'My goal' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 2, name: 'Goals in the circle' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Export my data' })).toBeInTheDocument()
  })

  it('gives Ghost neither a goal nor an export, and reads nothing for them', async () => {
    renderPage(undefined, ADMIN)
    await heading()
    await screen.findByText('Administrator')
    expect(screen.queryByRole('heading', { name: 'My goal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Export my data' })).not.toBeInTheDocument()
  })
})
