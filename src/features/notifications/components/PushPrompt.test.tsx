import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeNotificationService } from '@/test/fake-notification-service'
import { fakePushService } from '@/test/fake-push-service'
import { TestProviders } from '@/test/TestProviders'
import { offerPushPrompt, readPushPromptState } from '../push/push-prompt-store'
import type { PushSupport } from '../push/push-support'
import { PushPrompt } from './PushPrompt'

const KEY = 'BPublicKeyForTests'

function renderPrompt({
  support = 'supported',
  access = MEMBER,
  vapidPublicKey = KEY,
  push = fakePushService(),
}: {
  support?: PushSupport
  access?: typeof MEMBER
  vapidPublicKey?: string | null
  push?: ReturnType<typeof fakePushService>
} = {}) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={fakeAccessService(access)}
      notificationService={fakeNotificationService()}
      pushService={push}
    >
      <PushPrompt support={support} vapidPublicKey={vapidPublicKey} />
    </TestProviders>,
  )
  return { push }
}

const storeKey = `themirror.push-prompt.${TEST_USER.id}`

beforeEach(() => {
  window.localStorage.clear()
  vi.stubGlobal('Notification', { permission: 'default' })
})

describe('PushPrompt: where push works', () => {
  it('offers the 11 PM nudge and turns push on with the public key', async () => {
    const { push } = renderPrompt()
    await userEvent.click(await screen.findByRole('button', { name: 'Turn on the 11 PM nudge' }))
    await waitFor(() => expect(push.enable).toHaveBeenCalledWith(KEY))
  })

  it('goes away once this device is subscribed', async () => {
    renderPrompt({ push: fakePushService({ endpoint: 'https://fcm.googleapis.com/send/abc' }) })
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Not now' })).not.toBeInTheDocument(),
    )
    expect(
      screen.queryByRole('button', { name: 'Turn on the 11 PM nudge' }),
    ).not.toBeInTheDocument()
  })

  it('says why when turning on fails', async () => {
    const push = fakePushService()
    push.enable.mockRejectedValueOnce(new Error('nope'))
    renderPrompt({ push })
    await userEvent.click(await screen.findByRole('button', { name: 'Turn on the 11 PM nudge' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })
})

describe('PushPrompt: iPhone Safari that is not installed', () => {
  it('shows the Add to Home Screen steps and no button that cannot work', async () => {
    renderPrompt({ support: 'needs-home-screen' })
    expect(
      await screen.findByRole('heading', { name: 'Add The Mirror to your Home Screen.' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByText('Choose Add to Home Screen.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Turn on the 11 PM nudge' }),
    ).not.toBeInTheDocument()
  })
})

describe('PushPrompt: the permission was refused', () => {
  it('shows the fix-it steps, and offers the button again once it is allowed', async () => {
    vi.stubGlobal('Notification', { permission: 'denied' })
    renderPrompt()
    expect(
      await screen.findByRole('heading', { name: 'Notifications are blocked.' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Switch on Allow Notifications.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Turn on the 11 PM nudge' }),
    ).not.toBeInTheDocument()

    vi.stubGlobal('Notification', { permission: 'default' })
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }))
    expect(
      await screen.findByRole('button', { name: 'Turn on the 11 PM nudge' }),
    ).toBeInTheDocument()
  })
})

describe('PushPrompt: hidden', () => {
  it('does not show where push cannot work', async () => {
    const { push } = renderPrompt({ support: 'unsupported' })
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
    expect(push.currentEndpoint).not.toHaveBeenCalled()
  })

  it('does not show without a public key in the build', () => {
    renderPrompt({ vapidPublicKey: null })
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('does not show for the Ghost', async () => {
    const { push } = renderPrompt({ access: ADMIN })
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
    expect(push.currentEndpoint).not.toHaveBeenCalled()
  })
})

describe('PushPrompt: Not now', () => {
  it('is remembered per person on this device', async () => {
    renderPrompt()
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
    expect(readPushPromptState(TEST_USER.id)).toEqual({ dismissed: true, reoffered: false })
    expect(window.localStorage.getItem(storeKey)).not.toContain(TEST_USER.email)
  })

  it('stays hidden on the next visit, and for no one else', async () => {
    window.localStorage.setItem(storeKey, JSON.stringify({ dismissed: true, reoffered: false }))
    renderPrompt()
    await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
  })

  it('comes back once after a check-in is saved, and only once', async () => {
    renderPrompt()
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }))

    offerPushPrompt()
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }))
    expect(readPushPromptState(TEST_USER.id)).toEqual({ dismissed: true, reoffered: true })

    offerPushPrompt()
    expect(screen.queryByRole('region')).not.toBeInTheDocument()
  })

  it('does nothing for a card that was never dismissed', async () => {
    renderPrompt()
    await screen.findByRole('region')
    offerPushPrompt()
    expect(readPushPromptState(TEST_USER.id)).toEqual({ dismissed: false, reoffered: false })
  })
})
