import { focusManager, QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeNotificationService } from '@/test/fake-notification-service'
import { TestProviders } from '@/test/TestProviders'
import { BELL_COPY, notificationCopy } from '../copy'
import type { Notification } from '../types'
import { NotificationBell } from './NotificationBell'

const UNREAD_REACTION: Notification = {
  id: 'n1',
  kind: 'reaction',
  subjectId: 'post-1',
  actorName: 'Bob',
  createdAt: '2026-12-15T10:00:00Z',
  readAt: null,
}
const UNREAD_REMINDER: Notification = {
  id: 'n2',
  kind: 'checkin_reminder',
  subjectId: null,
  actorName: null,
  createdAt: '2026-12-15T16:30:00Z',
  readAt: null,
}
const READ_COMMENT: Notification = {
  id: 'n3',
  kind: 'comment',
  subjectId: 'post-1',
  actorName: 'Cara',
  createdAt: '2026-12-14T09:00:00Z',
  readAt: '2026-12-14T10:00:00Z',
}
const ALL = [UNREAD_REACTION, UNREAD_REMINDER, READ_COMMENT]
const POST = '00000000-0000-4000-8000-0000000000aa'

/** Shows where the router is, so a test can see where a tap went. */
function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{`${pathname}${search}`}</p>
}

type Options = {
  access?: typeof MEMBER
  isConfigured?: boolean
}

function renderBell(
  service = fakeNotificationService({ notifications: ALL }),
  { access = MEMBER, isConfigured = true }: Options = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={queryClient}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      notificationService={service}
    >
      <MemoryRouter initialEntries={['/home']}>
        <NotificationBell />
        <Where />
      </MemoryRouter>
    </TestProviders>,
  )
  return { service, queryClient }
}

/** The bell, once it has appeared (it waits for the signed-in member to be known). */
const bell = (name: string | RegExp = /^Notifications/) => screen.findByRole('button', { name })

afterEach(() => {
  focusManager.setFocused(undefined)
})

describe('NotificationBell: the unread count', () => {
  it('puts the unread count in its accessible name and shows a quiet dot, not a number', async () => {
    renderBell()
    const button = await bell('Notifications, 2 unread')
    expect(within(button).getByTestId('unread-dot')).toBeInTheDocument()
    expect(button).not.toHaveTextContent('2')
  })

  it('has no dot when nothing is unread', async () => {
    renderBell(fakeNotificationService({ notifications: [READ_COMMENT] }))
    const button = await bell('Notifications')
    expect(within(button).queryByTestId('unread-dot')).not.toBeInTheDocument()
  })

  it('is at least 44 pixels square, so it is easy to tap', async () => {
    renderBell()
    expect(await bell()).toHaveClass('size-11')
  })
})

describe('NotificationBell: the panel', () => {
  it('opens a list with the copy from copy.ts, newest first, and marks unread rows', async () => {
    renderBell()
    const user = userEvent.setup()
    await user.click(await bell('Notifications, 2 unread'))
    const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
    expect(within(panel).getByText(notificationCopy('reaction', 'Bob', 'n1'))).toBeInTheDocument()
    expect(
      within(panel).getByText(notificationCopy('checkin_reminder', null, 'n2')),
    ).toBeInTheDocument()
    expect(within(panel).getByText(notificationCopy('comment', 'Cara', 'n3'))).toBeInTheDocument()
    expect(within(panel).getAllByText(BELL_COPY.unread)).toHaveLength(2)
    // The order is the service's order (the database sorts newest first); the panel keeps it.
    const items = within(panel).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent(notificationCopy('reaction', 'Bob', 'n1'))
    expect(items[1]).toHaveTextContent(notificationCopy('checkin_reminder', null, 'n2'))
  })

  it('marks unread rows with weight as well as the dot and the word, and leaves read rows plain', async () => {
    renderBell()
    const user = userEvent.setup()
    await user.click(await bell('Notifications, 2 unread'))
    const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
    const unreadLine = within(panel).getByText(notificationCopy('reaction', 'Bob', 'n1'))
    const readLine = within(panel).getByText(notificationCopy('comment', 'Cara', 'n3'))
    expect(unreadLine).toHaveClass('font-semibold')
    expect(readLine).not.toHaveClass('font-semibold')
    expect(
      within(unreadLine.closest('li') as HTMLElement).getByText(BELL_COPY.unread),
    ).toBeInTheDocument()
  })

  it('shows the empty line when there is nothing to see', async () => {
    renderBell(fakeNotificationService())
    const user = userEvent.setup()
    await user.click(await bell())
    expect(await screen.findByText(BELL_COPY.empty)).toBeInTheDocument()
  })

  it('marks everything read, and the count goes away', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    renderBell(service)
    const user = userEvent.setup()
    await user.click(await bell('Notifications, 2 unread'))
    const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
    await user.click(within(panel).getByRole('button', { name: BELL_COPY.markAllRead }))
    await waitFor(() => expect(service.markAllRead).toHaveBeenCalledTimes(1))
    expect(await bell('Notifications')).toBeInTheDocument()
    expect(within(panel).queryByText(BELL_COPY.unread)).not.toBeInTheDocument()
  })

  it('disables mark-all-read when nothing is unread', async () => {
    renderBell(fakeNotificationService({ notifications: [READ_COMMENT] }))
    const user = userEvent.setup()
    await user.click(await bell())
    const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
    expect(within(panel).getByRole('button', { name: BELL_COPY.markAllRead })).toBeDisabled()
  })

  it('shows a safe message, never the server text, when marking read fails', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    service.markAllRead.mockRejectedValueOnce(new Error('secret server detail'))
    renderBell(service)
    const user = userEvent.setup()
    await user.click(await bell())
    const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
    await user.click(within(panel).getByRole('button', { name: BELL_COPY.markAllRead }))
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    )
    expect(document.body.textContent).not.toContain('secret server detail')
  })

  it('closes on Escape and gives focus back to the bell', async () => {
    renderBell()
    const user = userEvent.setup()
    const button = await bell()
    await user.click(button)
    await screen.findByRole('dialog')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(button).toHaveFocus()
  })

  it('opens from the keyboard', async () => {
    renderBell()
    const user = userEvent.setup()
    const button = await bell()
    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('dialog', { name: BELL_COPY.title })).toBeInTheDocument()
  })

  it('reads the list again when the window regains focus', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    renderBell(service)
    await bell()
    await waitFor(() => expect(service.countUnread).toHaveBeenCalledTimes(1))
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    await waitFor(() => expect(service.countUnread.mock.calls.length).toBeGreaterThanOrEqual(2))
  })
})

describe('NotificationBell: opening what a notification is about', () => {
  const where = () => screen.getByTestId('where')
  /** The tappable line that shows this text. */
  const rowFor = (panel: HTMLElement, text: string) =>
    within(panel).getByText(text).closest('button') as HTMLElement

  /** jsdom has no service worker container: a plain event target stands in for it. */
  function withServiceWorker() {
    const container = new EventTarget()
    Object.defineProperty(navigator, 'serviceWorker', { value: container, configurable: true })
    return container
  }

  async function openPanel() {
    const user = userEvent.setup()
    await user.click(await bell())
    const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
    return { user, panel }
  }

  it('opens the post a reaction is about, marks that row read, and closes the panel', async () => {
    const service = fakeNotificationService({
      notifications: [{ ...UNREAD_REACTION, subjectId: POST }],
    })
    renderBell(service)
    const { user, panel } = await openPanel()
    await user.click(rowFor(panel, notificationCopy('reaction', 'Bob', 'n1')))
    expect(where()).toHaveTextContent(`/post/${POST}`)
    expect(service.markRead).toHaveBeenCalledWith(['n1'])
    expect(service.markAllRead).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await bell('Notifications')).toBeInTheDocument()
  })

  it('opens the check-in from a reminder', async () => {
    const service = fakeNotificationService({ notifications: [UNREAD_REMINDER] })
    renderBell(service)
    const { user, panel } = await openPanel()
    await user.click(rowFor(panel, notificationCopy('checkin_reminder', null, 'n2')))
    expect(where()).toHaveTextContent('/home?checkin=1')
  })

  it('opens a row that is already read without marking anything', async () => {
    const service = fakeNotificationService({
      notifications: [{ ...READ_COMMENT, subjectId: POST }],
    })
    renderBell(service)
    const { user, panel } = await openPanel()
    await user.click(rowFor(panel, notificationCopy('comment', 'Cara', 'n3')))
    expect(where()).toHaveTextContent(`/post/${POST}`)
    expect(service.markRead).not.toHaveBeenCalled()
  })

  it('folds several unread posts into one line, and opening it marks them all read', async () => {
    const posts: Notification[] = ['a', 'b', 'c'].map((id) => ({
      id,
      kind: 'post',
      subjectId: `${POST}`,
      actorName: 'Bob',
      createdAt: '2026-12-15T10:00:00Z',
      readAt: null,
    }))
    const service = fakeNotificationService({ notifications: posts })
    renderBell(service)
    const { user, panel } = await openPanel()
    expect(within(panel).getAllByRole('listitem')).toHaveLength(1)
    await user.click(rowFor(panel, BELL_COPY.newPosts(3)))
    expect(service.markRead).toHaveBeenCalledWith(['a', 'b', 'c'])
    expect(where()).toHaveTextContent('/home')
  })

  it('goes to the page a tapped phone notification names, with the router and no reload', async () => {
    const container = withServiceWorker()
    try {
      renderBell()
      await bell()
      container.dispatchEvent(
        new MessageEvent('message', { data: { type: 'mirror:navigate', url: `/post/${POST}` } }),
      )
      await waitFor(() => expect(where()).toHaveTextContent(`/post/${POST}`))
    } finally {
      Reflect.deleteProperty(navigator, 'serviceWorker')
    }
  })

  it('ignores a message that is not for it, and a page outside the app', async () => {
    const container = withServiceWorker()
    try {
      renderBell()
      await bell()
      container.dispatchEvent(
        new MessageEvent('message', { data: { type: 'other', url: '/profile' } }),
      )
      container.dispatchEvent(new MessageEvent('message', { data: 'text' }))
      container.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'mirror:navigate', url: 'https://evil.example/x' },
        }),
      )
      // A page outside the app falls back to Home, which is where this test already is.
      await waitFor(() => expect(where()).toHaveTextContent('/home'))
      expect(where()).not.toHaveTextContent('profile')
    } finally {
      Reflect.deleteProperty(navigator, 'serviceWorker')
    }
  })

  it('puts the unread count on the app icon where the browser can, and clears it when nothing is unread', async () => {
    const setAppBadge = vi.fn(() => Promise.resolve())
    const clearAppBadge = vi.fn(() => Promise.resolve())
    Object.assign(navigator, { setAppBadge, clearAppBadge })
    try {
      renderBell()
      await bell('Notifications, 2 unread')
      await waitFor(() => expect(setAppBadge).toHaveBeenCalledWith(2))
      const user = userEvent.setup()
      await user.click(await bell())
      const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
      await user.click(within(panel).getByRole('button', { name: BELL_COPY.markAllRead }))
      await waitFor(() => expect(clearAppBadge).toHaveBeenCalled())
    } finally {
      Reflect.deleteProperty(navigator, 'setAppBadge')
      Reflect.deleteProperty(navigator, 'clearAppBadge')
    }
  })
})

describe('NotificationBell: notification settings', () => {
  async function openSettings() {
    const user = userEvent.setup()
    await user.click(await bell())
    const panel = await screen.findByRole('dialog', { name: BELL_COPY.title })
    await user.click(within(panel).getByRole('button', { name: 'Notification settings' }))
    const sheet = await screen.findByRole('dialog', { name: 'Notification settings' })
    return { user, sheet }
  }

  it('opens a sheet with both preference switches, and the panel closes behind it', async () => {
    renderBell()
    const { sheet } = await openSettings()
    expect(
      await within(sheet).findByRole('switch', { name: 'Activity notifications' }),
    ).toBeChecked()
    expect(within(sheet).getByRole('switch', { name: 'Accountability nudges' })).toBeChecked()
    expect(screen.queryByRole('dialog', { name: BELL_COPY.title })).not.toBeInTheDocument()
  })

  it('saves a change for the signed-in member', async () => {
    const { service } = renderBell()
    const { user, sheet } = await openSettings()
    await user.click(await within(sheet).findByRole('switch', { name: 'Accountability nudges' }))
    expect(await within(sheet).findByText('Preferences saved.')).toBeInTheDocument()
    expect(service.savePreferences).toHaveBeenCalledWith(TEST_USER.id, {
      activity: true,
      nudges: false,
    })
  })

  it('closes on Escape and gives focus back to the bell', async () => {
    renderBell()
    const { user } = await openSettings()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await bell()).toHaveFocus()
  })
})

describe('NotificationBell: failures', () => {
  it('shows a safe message and retries a list that failed to load', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    service.listNotifications.mockRejectedValueOnce(new Error('secret server detail'))
    renderBell(service)
    const user = userEvent.setup()
    await user.click(await bell())
    expect(await screen.findByRole('alert')).toHaveTextContent(BELL_COPY.loadFailed)
    expect(document.body.textContent).not.toContain('secret server detail')
    await user.click(screen.getByRole('button', { name: BELL_COPY.retry }))
    expect(await screen.findByText(notificationCopy('reaction', 'Bob', 'n1'))).toBeInTheDocument()
  })

  it('uses the network message when the connection is down', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    service.listNotifications.mockRejectedValueOnce(new AppError('network'))
    renderBell(service)
    const user = userEvent.setup()
    await user.click(await bell())
    expect(await screen.findByText(/reach the server/)).toBeInTheDocument()
  })
})

describe('NotificationBell: who sees it and what it reads', () => {
  it('shows nothing to the admin, who is not a member', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    const { queryClient } = renderBell(service, { access: ADMIN })
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(screen.queryByRole('button', { name: /^Notifications/ })).not.toBeInTheDocument()
    expect(service.countUnread).not.toHaveBeenCalled()
    expect(service.listNotifications).not.toHaveBeenCalled()
  })

  it('shows nothing to a signed-in person who is not a member', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    const { queryClient } = renderBell(service, { access: NON_MEMBER })
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(screen.queryByRole('button', { name: /^Notifications/ })).not.toBeInTheDocument()
    expect(service.countUnread).not.toHaveBeenCalled()
  })

  it('makes no calls at all when Supabase is not configured', async () => {
    const service = fakeNotificationService({ notifications: ALL })
    const { queryClient } = renderBell(service, { isConfigured: false })
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(screen.queryByRole('button', { name: /^Notifications/ })).not.toBeInTheDocument()
    expect(service.countUnread).not.toHaveBeenCalled()
    expect(service.listNotifications).not.toHaveBeenCalled()
    expect(service.markAllRead).not.toHaveBeenCalled()
    expect(service.getPreferences).not.toHaveBeenCalled()
  })

  it('never shows an email, even in the panel', async () => {
    renderBell()
    const user = userEvent.setup()
    await user.click(await bell())
    await screen.findByRole('dialog')
    expect(document.body.textContent).not.toContain(TEST_USER.email)
    expect(document.body.textContent).not.toContain('@')
  })
})
