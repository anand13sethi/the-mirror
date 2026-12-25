import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeGhostService } from '@/test/fake-ghost-service'
import { TestProviders } from '@/test/TestProviders'
import { GhostServiceContext } from '../hooks/ghost-service-context'
import type {
  AdminActionEntry,
  GhostMember,
  GhostWaitingAccount,
  MemberActivity,
  RecentPost,
} from '../types'
import { GhostConsole } from './GhostConsole'
import { formatDay } from './format'

const BOB: GhostMember = {
  id: 'm1',
  displayName: 'Bob',
  joinedAt: '2026-12-10T10:00:00Z',
  admittedByName: 'Alice',
}
const CARL: GhostMember = {
  id: 'm2',
  displayName: 'Carl',
  joinedAt: '2026-12-11T10:00:00Z',
  admittedByName: null,
}
const DANA: GhostWaitingAccount = {
  id: 'w1',
  displayName: 'Dana',
  signedUpAt: '2026-12-15T09:00:00Z',
}
const POST: RecentPost = {
  id: 'p1',
  authorName: 'Erin',
  kind: 'update',
  createdAt: '2026-12-15T08:00:00Z',
  body: 'Ran five kilometres before work',
  photoUrl: null,
}
const CHECKIN: RecentPost = {
  id: 'p2',
  authorName: 'Frank',
  kind: 'checkin',
  createdAt: '2026-12-15T07:00:00Z',
  body: '',
  photoUrl: null,
}
const PHOTO_POST: RecentPost = {
  id: 'p3',
  authorName: 'Gita',
  kind: 'showing_off',
  createdAt: '2026-12-15T06:00:00Z',
  body: '',
  photoUrl: 'https://files.example.test/signed/thumb.jpg',
}
const ACTIVITY: MemberActivity = {
  userId: 'm1',
  displayName: 'Hana',
  lastPostAt: '2026-12-14T08:00:00Z',
  lastCheckinDay: '2026-12-14',
  checkinDays14: 9,
  notificationsOn: true,
  pushEnabled: false,
}
const QUIET: MemberActivity = {
  userId: 'm2',
  displayName: 'Ivo',
  lastPostAt: null,
  lastCheckinDay: null,
  checkinDays14: 0,
  notificationsOn: false,
  pushEnabled: true,
}
const LOG: AdminActionEntry[] = [
  {
    id: 'a1',
    action: 'admit',
    target: 'Dana',
    createdAt: '2026-12-15T09:30:00Z',
    actorName: 'Ghost',
  },
  {
    id: 'a2',
    action: 'delete_post',
    target: 'post by Erin',
    createdAt: '2026-12-15T09:00:00Z',
    actorName: null,
  },
  {
    id: 'a3',
    action: 'publish_report',
    target: 'week of 2026-11-02',
    createdAt: '2026-12-14T09:00:00Z',
    actorName: 'Ghost',
  },
]

type Options = { isAdmin?: boolean }

function renderConsole(
  service = fakeGhostService({
    members: [BOB, CARL],
    waiting: [DANA],
    posts: [POST, CHECKIN],
  }),
  { isAdmin = true }: Options = {},
) {
  const accessService = fakeAccessService(isAdmin ? ADMIN : MEMBER)
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={accessService}
    >
      <GhostServiceContext value={service}>
        <GhostConsole />
      </GhostServiceContext>
    </TestProviders>,
  )
  return { service }
}

describe('GhostConsole: who sees it', () => {
  it('renders nothing for anyone who is not the Ghost, and reads nothing', async () => {
    const { service } = renderConsole(undefined, { isAdmin: false })
    // Let the access answer arrive, then check nothing rendered.
    await waitFor(() => expect(screen.queryByText('Members')).not.toBeInTheDocument())
    expect(document.body.textContent).toBe('')
    expect(service.listMembers).not.toHaveBeenCalled()
    expect(service.listWaiting).not.toHaveBeenCalled()
    expect(service.listRecentPosts).not.toHaveBeenCalled()
    expect(service.listOverview).not.toHaveBeenCalled()
    expect(service.listMissedWeeks).not.toHaveBeenCalled()
    expect(service.listActions).not.toHaveBeenCalled()
  })
})

describe('GhostConsole: lists', () => {
  it('shows the members, the waiting accounts and the recent posts', async () => {
    renderConsole()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Members and accounts' }),
    ).toBeInTheDocument()

    const members = (await screen.findByText('Bob')).closest('li') as HTMLElement
    expect(within(members).getByText(/admitted by alice/i)).toBeInTheDocument()
    const carl = screen.getByText('Carl').closest('li') as HTMLElement
    expect(within(carl).getByText(/Joined/)).toBeInTheDocument()
    expect(within(carl).queryByText(/admitted by/i)).not.toBeInTheDocument()

    expect(screen.getByText('Dana')).toBeInTheDocument()
    expect(screen.getByText(/Signed up/)).toBeInTheDocument()

    expect(screen.getByText(/Update · /)).toBeInTheDocument()
    expect(screen.getByText(/Check-in · /)).toBeInTheDocument()
  })

  it('never shows an email', async () => {
    renderConsole()
    await screen.findByText('Bob')
    expect(document.body.textContent).not.toContain(TEST_USER.email)
    expect(document.body.textContent).not.toContain('@')
  })

  it('shows empty text when there is nothing to list', async () => {
    renderConsole(fakeGhostService())
    expect(await screen.findAllByText('No members yet.')).toHaveLength(1)
    expect(screen.getByText('No one is waiting.')).toBeInTheDocument()
    expect(screen.getByText('No posts yet.')).toBeInTheDocument()
    expect(screen.getByText('No weekly report is missing.')).toBeInTheDocument()
    expect(screen.getByText('Nothing yet.')).toBeInTheDocument()
  })

  it('shows a safe message and retries a list that failed to load', async () => {
    const service = fakeGhostService({ members: [BOB], waiting: [DANA], posts: [] })
    service.listMembers.mockRejectedValueOnce(new AppError('network'))
    renderConsole(service)
    expect(await screen.findByText(/reach the server/)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('secret')
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Bob')).toBeInTheDocument()
  })
})

describe('GhostConsole: removing a member', () => {
  it('asks first, and only Confirm removes the member', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Remove Bob' }))
    expect(
      screen.getByText(
        'Remove Bob? They will lose access to the group until they are admitted again.',
      ),
    ).toBeInTheDocument()
    expect(service.remove).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm remove Bob' }))
    await waitFor(() => expect(service.remove).toHaveBeenCalledWith('m1'))
  })

  it('does nothing when the Ghost cancels', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Remove Bob' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(service.remove).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Remove Bob' })).toBeInTheDocument()
  })

  it('reads the lists again after a removal', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Remove Bob' }))
    await user.click(screen.getByRole('button', { name: 'Confirm remove Bob' }))
    await waitFor(() => expect(service.listMembers.mock.calls.length).toBeGreaterThanOrEqual(2))
  })
})

describe('GhostConsole: admitting', () => {
  it('asks first, saying what the admitted person will see', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Admit Dana' }))
    expect(
      screen.getByText("Admit Dana? They will see the group's posts and check-ins."),
    ).toBeInTheDocument()
    expect(service.admit).not.toHaveBeenCalled()
  })

  it('does nothing when the Ghost cancels', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Admit Dana' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(service.admit).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Admit Dana' })).toBeInTheDocument()
  })

  it('admits a waiting account only after Confirm, then reads the lists again', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Admit Dana' }))
    await user.click(screen.getByRole('button', { name: 'Confirm admit Dana' }))
    await waitFor(() => expect(service.admit).toHaveBeenCalledWith('w1'))
    await waitFor(() => expect(service.listWaiting.mock.calls.length).toBeGreaterThanOrEqual(2))
  })
})

describe('GhostConsole: deleting a post', () => {
  it('asks first, and only Confirm deletes the post', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Delete post by Erin' }))
    expect(service.deletePost).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Confirm delete post by Erin' }))
    await waitFor(() => expect(service.deletePost).toHaveBeenCalledWith('p1'))
  })

  it('reads the lists again after a delete', async () => {
    const { service } = renderConsole()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Delete post by Erin' }))
    await user.click(screen.getByRole('button', { name: 'Confirm delete post by Erin' }))
    await waitFor(() => expect(service.listRecentPosts.mock.calls.length).toBeGreaterThanOrEqual(2))
  })
})

describe('GhostConsole: failures', () => {
  it('shows safe text, never the server text, when a change fails', async () => {
    const service = fakeGhostService({ waiting: [DANA] })
    service.admit.mockRejectedValueOnce(new Error('secret server detail'))
    renderConsole(service)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Admit Dana' }))
    await user.click(screen.getByRole('button', { name: 'Confirm admit Dana' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong. Please try again.')
    expect(document.body.textContent).not.toContain('secret server detail')
  })
})

describe('GhostConsole: recent posts', () => {
  it('shows a text snippet, and a thumbnail for a photo', async () => {
    renderConsole(fakeGhostService({ posts: [POST, PHOTO_POST, CHECKIN] }))
    const post = (await screen.findByText('Erin')).closest('li') as HTMLElement
    expect(within(post).getByText('Ran five kilometres before work')).toBeInTheDocument()
    expect(within(post).queryByRole('img')).not.toBeInTheDocument()

    const photo = screen.getByText('Gita').closest('li') as HTMLElement
    expect(within(photo).getByRole('img', { name: 'Photo in the post by Gita' })).toHaveAttribute(
      'src',
      PHOTO_POST.photoUrl,
    )
  })

  it('shortens a long text to a snippet', async () => {
    const long = { ...POST, body: `${'word '.repeat(60)}end` }
    renderConsole(fakeGhostService({ posts: [long] }))
    const post = (await screen.findByText('Erin')).closest('li') as HTMLElement
    const text = within(post).getByText(/^word word/).textContent ?? ''
    expect(text.length).toBeLessThanOrEqual(125)
    expect(text.endsWith('…')).toBe(true)
  })
})

describe('GhostConsole: how everyone is doing', () => {
  it('shows dates, the 14-day count and the two flags, and nothing private', async () => {
    renderConsole(fakeGhostService({ overview: [ACTIVITY, QUIET] }))
    const hana = (await screen.findByText('Hana')).closest('li') as HTMLElement
    expect(within(hana).getByText(/Last post .*2026/)).toBeInTheDocument()
    expect(
      within(hana).getByText(new RegExp(`Last check-in ${formatDay('2026-12-14')}`)),
    ).toBeInTheDocument()
    expect(within(hana).getByText('9/14 days checked in')).toBeInTheDocument()
    expect(within(hana).getByText(/Notifications on/)).toBeInTheDocument()
    expect(within(hana).getByText(/Phone push not set up/)).toBeInTheDocument()

    const ivo = screen.getByText('Ivo').closest('li') as HTMLElement
    expect(within(ivo).getByText(/Last post never · Last check-in never/)).toBeInTheDocument()
    expect(within(ivo).getByText('0/14 days checked in')).toBeInTheDocument()
    expect(within(ivo).getByText(/Notifications off/)).toBeInTheDocument()
    expect(within(ivo).getByText(/Phone push set up/)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/weight|waist|body fat|https?:\/\/push/i)
  })
})

describe('GhostConsole: missed weekly reports', () => {
  const missed = () => fakeGhostService({ missedWeeks: ['2026-11-09', '2026-11-02'] })

  it('lists each missed week with a Publish missed report button', async () => {
    renderConsole(missed())
    expect(await screen.findByText(`Week of ${formatDay('2026-11-09')}`)).toBeInTheDocument()
    expect(screen.getByText(`Week of ${formatDay('2026-11-02')}`)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /^Publish missed report week of / })).toHaveLength(
      2,
    )
  })

  it('asks first, then publishes that week and reads the lists again', async () => {
    const service = missed()
    renderConsole(service)
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole('button', {
        name: `Publish missed report week of ${formatDay('2026-11-02')}`,
      }),
    )
    expect(
      screen.getByText(
        `Publish the report for the week of ${formatDay('2026-11-02')}? Members are notified.`,
      ),
    ).toBeInTheDocument()
    expect(service.publishMissedReport).not.toHaveBeenCalled()
    await user.click(
      screen.getByRole('button', {
        name: `Confirm publish missed report week of ${formatDay('2026-11-02')}`,
      }),
    )
    await waitFor(() => expect(service.publishMissedReport).toHaveBeenCalledWith('2026-11-02'))
    await waitFor(() => expect(service.listMissedWeeks.mock.calls.length).toBeGreaterThanOrEqual(2))
    await waitFor(() => expect(service.listActions.mock.calls.length).toBeGreaterThanOrEqual(2))
  })

  it('does nothing when the Ghost cancels', async () => {
    const service = missed()
    renderConsole(service)
    const user = userEvent.setup()
    await user.click((await screen.findAllByRole('button', { name: /^Publish missed report/ }))[0]!)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(service.publishMissedReport).not.toHaveBeenCalled()
  })

  it('shows safe text when publishing fails', async () => {
    const service = missed()
    service.publishMissedReport.mockRejectedValueOnce(new Error('secret server detail'))
    renderConsole(service)
    const user = userEvent.setup()
    await user.click((await screen.findAllByRole('button', { name: /^Publish missed report/ }))[0]!)
    await user.click(screen.getByRole('button', { name: /^Confirm publish missed report/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong')
    expect(document.body.textContent).not.toContain('secret server detail')
  })
})

describe('GhostConsole: the action log', () => {
  it('reads each line in words, with who did it and when', async () => {
    renderConsole(fakeGhostService({ actions: LOG }))
    expect(await screen.findByText('Ghost admitted Dana')).toBeInTheDocument()
    expect(screen.getByText('A former Ghost deleted a post by Erin')).toBeInTheDocument()
    expect(
      screen.getByText('Ghost published the report for the week of 2026-11-02'),
    ).toBeInTheDocument()
  })
})
