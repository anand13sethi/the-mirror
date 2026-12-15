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
import type { GhostMember, GhostWaitingAccount, RecentPost } from '../types'
import { GhostConsole } from './GhostConsole'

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
}
const CHECKIN: RecentPost = {
  id: 'p2',
  authorName: 'Frank',
  kind: 'checkin',
  createdAt: '2026-12-15T07:00:00Z',
}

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
    expect(await screen.findByText('No members yet.')).toBeInTheDocument()
    expect(screen.getByText('No one is waiting.')).toBeInTheDocument()
    expect(screen.getByText('No posts yet.')).toBeInTheDocument()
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
