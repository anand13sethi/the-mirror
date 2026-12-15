import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakePushService } from '@/test/fake-push-service'
import { TestProviders } from '@/test/TestProviders'
import type { PushSupport } from '../push/push-support'
import { PhoneNotifications } from './PhoneNotifications'

// A fake key of the right shape. The component only passes it on; it is not a real key.
const VAPID_KEY = `B${'A'.repeat(86)}`

type SectionOptions = {
  support?: PushSupport
  /** `null` renders a build with no VAPID key; left out, the test build gets VAPID_KEY. */
  vapidPublicKey?: string | null
  endpoint?: string | null
  access?: Parameters<typeof fakeAccessService>[0]
}

function renderSection({
  support = 'supported',
  vapidPublicKey = VAPID_KEY,
  endpoint = null,
  access = MEMBER,
}: SectionOptions = {}) {
  const push = fakePushService({ endpoint })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={queryClient}
      accessService={fakeAccessService(access)}
      pushService={push}
    >
      <PhoneNotifications vapidPublicKey={vapidPublicKey} support={support} />
    </TestProviders>,
  )
  return { push }
}

describe('PhoneNotifications', () => {
  it('shows nothing when the build has no VAPID public key', () => {
    renderSection({ vapidPublicKey: null })
    expect(screen.queryByRole('heading', { name: 'Phone notifications' })).not.toBeInTheDocument()
  })

  it('tells a browser that cannot receive them so, with no switch', async () => {
    renderSection({ support: 'unsupported' })
    expect(await screen.findByText(/can’t receive phone notifications/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('tells an iPhone in a browser tab to add the app to the Home Screen first', async () => {
    renderSection({ support: 'needs-home-screen' })
    expect(await screen.findByText(/first add The Mirror to your Home Screen/)).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('turns phone notifications on for this browser when the member asks', async () => {
    const { push } = renderSection({ endpoint: null })
    await userEvent.click(
      await screen.findByRole('button', { name: 'Turn on phone notifications' }),
    )
    expect(push.enable).toHaveBeenCalledWith(VAPID_KEY)
    expect(await screen.findByText('On for this browser.')).toBeInTheDocument()
  })

  it('turns them off for this browser when the member asks', async () => {
    const { push } = renderSection({ endpoint: 'https://push.example.test/send/device-a' })
    await userEvent.click(await screen.findByRole('button', { name: 'Turn off' }))
    expect(push.disable).toHaveBeenCalledTimes(1)
    expect(
      await screen.findByRole('button', { name: 'Turn on phone notifications' }),
    ).toBeInTheDocument()
  })

  it('shows the safe message when turning them on fails', async () => {
    const push = fakePushService({ endpoint: null })
    push.enable.mockRejectedValueOnce(
      new AppError('validation', { message: 'Notifications are blocked for The Mirror.' }),
    )
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={queryClient}
        accessService={fakeAccessService(MEMBER)}
        pushService={push}
      >
        <PhoneNotifications vapidPublicKey={VAPID_KEY} support="supported" />
      </TestProviders>,
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Turn on phone notifications' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Notifications are blocked for The Mirror.',
    )
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Turn on phone notifications' })).toBeEnabled(),
    )
  })

  it('shows nothing and reads no subscription for someone who is not a member', async () => {
    const { push } = renderSection({ access: ADMIN })
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(screen.queryByRole('heading', { name: 'Phone notifications' })).not.toBeInTheDocument()
    expect(push.currentEndpoint).not.toHaveBeenCalled()
  })
})
