import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeMembershipService } from '@/test/fake-membership-service'
import { TestProviders } from '@/test/TestProviders'
import type { Proposal, WaitingAccount } from '../types'
import { MembershipSheet } from './MembershipSheet'

vi.mock('sonner', () => ({ toast: vi.fn() }))

const DANA: WaitingAccount = {
  id: 'waiting-1',
  displayName: 'Dana',
  signedUpAt: '2026-12-15T13:10:00Z',
  hasPendingProposal: false,
}
const ELI: WaitingAccount = {
  id: 'waiting-2',
  displayName: 'Eli',
  signedUpAt: '2026-12-15T14:00:00Z',
  hasPendingProposal: true,
}
const OPEN: Proposal = {
  id: 'proposal-1',
  candidateName: 'Eli',
  proposerName: 'Alice',
  status: 'pending',
  yesCount: 1,
  noCount: 2,
  yesNeeded: 3,
  myVote: null,
  admittedDirectly: false,
}
const DONE: Proposal = {
  id: 'proposal-2',
  candidateName: 'Fay',
  proposerName: 'Bob',
  status: 'approved',
  yesCount: 3,
  noCount: 0,
  yesNeeded: 2,
  myVote: true,
  admittedDirectly: false,
}

type Options = { access?: typeof MEMBER; accessError?: Error; isConfigured?: boolean }

function renderSheet(service = fakeMembershipService(), options: Options = {}) {
  const { access = MEMBER, accessError, isConfigured = true } = options
  const accessService = fakeAccessService(access, accessError)
  const onOpenChange = vi.fn()
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={accessService}
      membershipService={service}
    >
      <MembershipSheet open onOpenChange={onOpenChange} />
    </TestProviders>,
  )
  return { service, accessService, onOpenChange }
}

beforeEach(() => {
  vi.mocked(toast).mockClear()
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MembershipSheet: the invite block', () => {
  it('is a dialog called "The circle" with the sign-up link and both steps', async () => {
    renderSheet()
    const sheet = await screen.findByRole('dialog', { name: 'The circle' })
    expect(within(sheet).getByText('1. Send them the sign-up link')).toBeInTheDocument()
    expect(within(sheet).getByRole('textbox', { name: 'Sign-up link' })).toHaveValue(
      `${window.location.origin}/register`,
    )
    expect(
      within(sheet).getByText(/Once they have signed up they appear below/),
    ).toBeInTheDocument()
  })

  it('copies the link and says so', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderSheet()
    await userEvent.click(await screen.findByRole('button', { name: 'Copy link' }))
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/register`)
    expect(toast).toHaveBeenCalledWith('Link copied.')
  })

  it('says so, without a toast, when the clipboard is not available', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    renderSheet()
    await userEvent.click(await screen.findByRole('button', { name: 'Copy link' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/Select the link/)
    expect(toast).not.toHaveBeenCalled()
  })

  it('says so when the clipboard refuses', async () => {
    const writeText = vi.fn(() => Promise.reject(new Error('denied')))
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    renderSheet()
    await userEvent.click(await screen.findByRole('button', { name: 'Copy link' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/Select the link/)
  })
})

describe('MembershipSheet: reads and states', () => {
  it('shows the invite block and a note, and calls nothing, when Supabase is not configured', () => {
    const { service, accessService } = renderSheet(undefined, { isConfigured: false })
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument()
    expect(screen.getByText('Proposals and votes will show here.')).toBeInTheDocument()
    expect(accessService.getAccess).not.toHaveBeenCalled()
    for (const call of Object.values(service)) expect(call).not.toHaveBeenCalled()
  })

  it('shows a loading state, then an empty line when nobody is waiting', async () => {
    renderSheet()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(await screen.findByText(/No one is waiting for approval/)).toBeInTheDocument()
  })

  it('does not read anything for someone who is not in the group', async () => {
    const { service } = renderSheet(undefined, { access: NON_MEMBER })
    expect(await screen.findByText('Proposals and votes will show here.')).toBeInTheDocument()
    expect(service.listWaiting).not.toHaveBeenCalled()
    expect(service.listProposals).not.toHaveBeenCalled()
  })

  it('shows a safe message, with a retry, when the lists cannot be read', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    service.listProposals.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderSheet(service)
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't reach the server")
    expect(screen.queryByText(/socket hang up/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Dana')).toBeInTheDocument()
  })

  it('shows a safe message when the access check fails', async () => {
    renderSheet(undefined, { accessError: new AppError('auth') })
    expect(await screen.findByRole('alert')).toHaveTextContent('You need to sign in')
  })
})

describe('MembershipSheet: a member', () => {
  it('sees waiting accounts by name with a Propose button for each who has none', async () => {
    renderSheet(fakeMembershipService({ waiting: [DANA, ELI] }))
    expect(await screen.findByText('Dana')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Propose Dana' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Propose Eli' })).not.toBeInTheDocument()
    expect(screen.getByText('Proposed')).toBeInTheDocument()
  })

  it('shows when each waiting account signed up, and never an email', async () => {
    renderSheet(fakeMembershipService({ waiting: [DANA] }))
    const time = await screen.findByText(/^Signed up /)
    expect(time.closest('time')).toHaveAttribute('datetime', '2026-12-15T13:10:00Z')
    expect(document.body.textContent).not.toMatch(/@/)
  })

  it('proposes through the service, reads again and confirms with a toast', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    renderSheet(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Propose Dana' }))
    expect(service.propose).not.toHaveBeenCalled()
    expect(
      screen.getByText('Propose Dana? The members vote on whether to admit them.'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm propose Dana' }))
    await waitFor(() => expect(service.propose).toHaveBeenCalledWith('waiting-1'))
    await waitFor(() => expect(service.listWaiting).toHaveBeenCalledTimes(2))
    expect(toast).toHaveBeenCalledWith('Proposed. Now the circle decides.')
  })

  it('shows only the votes for a decided proposal, with no "needed" count', async () => {
    renderSheet(fakeMembershipService({ proposals: [DONE] }))
    expect(await screen.findByText(/Proposed by Bob · Yes 3 · No 0/)).toBeInTheDocument()
    expect(screen.queryByText(/needed/)).not.toBeInTheDocument()
  })

  it('shows proposals with who proposed, the counts, and Yes and No votes', async () => {
    const service = fakeMembershipService({ proposals: [OPEN] })
    renderSheet(service)
    expect(await screen.findByRole('heading', { level: 3, name: 'Proposals' })).toBeInTheDocument()
    expect(screen.getByText(/Proposed by Alice · Yes 1 · 3 needed · No 2/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Vote yes for Eli' }))
    await waitFor(() => expect(service.vote).toHaveBeenCalledWith('proposal-1', true))
    await userEvent.click(screen.getByRole('button', { name: 'Vote no for Eli' }))
    await waitFor(() => expect(service.vote).toHaveBeenCalledWith('proposal-1', false))
  })

  it('marks the voter’s own vote', async () => {
    renderSheet(fakeMembershipService({ proposals: [{ ...OPEN, myVote: false }] }))
    expect(await screen.findByRole('button', { name: 'Vote no for Eli' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Vote yes for Eli' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('lists decisions with the vote buttons disabled', async () => {
    renderSheet(fakeMembershipService({ proposals: [DONE] }))
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Recent decisions' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Admitted')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vote yes for Fay' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Vote no for Fay' })).toBeDisabled()
  })

  it('labels a direct admission "Admitted by an admin", not "Admitted"', async () => {
    renderSheet(
      fakeMembershipService({
        proposals: [{ ...DONE, yesCount: 1, noCount: 0, admittedDirectly: true }],
      }),
    )
    expect(await screen.findByText('Admitted by an admin')).toBeInTheDocument()
    expect(screen.queryByText('Admitted')).not.toBeInTheDocument()
  })

  it('gets no Admit or Remove buttons', async () => {
    renderSheet(
      fakeMembershipService({ waiting: [DANA], members: [{ id: 'm1', displayName: 'Bob' }] }),
    )
    await screen.findByText('Dana')
    expect(screen.queryByRole('button', { name: /admit/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
  })

  it('shows a short safe message when an action fails, never the server text', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    service.propose.mockRejectedValue(
      new AppError('validation', { cause: new Error('duplicate key value violates unique index') }),
    )
    renderSheet(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Propose Dana' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm propose Dana' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Something in that doesn't look right")
    expect(alert).not.toHaveTextContent(/duplicate key|unique index/)
    expect(toast).not.toHaveBeenCalled()
  })

  it('shows no email anywhere', async () => {
    renderSheet(
      fakeMembershipService({
        waiting: [DANA, ELI],
        proposals: [OPEN, DONE],
        members: [{ id: 'm1', displayName: 'Bob' }],
      }),
      { access: ADMIN },
    )
    await screen.findByText('Dana')
    expect(document.body).not.toHaveTextContent(/@/)
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })
})

describe('MembershipSheet: the admin', () => {
  const members = [{ id: 'member-1', displayName: 'Bob' }]

  it('sees Admit and Remove, no Propose and no vote buttons', async () => {
    renderSheet(fakeMembershipService({ waiting: [DANA], proposals: [OPEN], members }), {
      access: ADMIN,
    })
    expect(await screen.findByRole('button', { name: 'Admit Dana' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove Bob' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /propose/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /vote/i })).not.toBeInTheDocument()
    expect(screen.getByText(/Yes 1 · 3 needed · No 2/)).toBeInTheDocument()
  })

  it('admits through the service', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    renderSheet(service, { access: ADMIN })
    await userEvent.click(await screen.findByRole('button', { name: 'Admit Dana' }))
    expect(service.admit).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm admit Dana' }))
    await waitFor(() => expect(service.admit).toHaveBeenCalledWith('waiting-1'))
  })

  it('does not admit when the Ghost cancels the confirmation', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    renderSheet(service, { access: ADMIN })
    await userEvent.click(await screen.findByRole('button', { name: 'Admit Dana' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(service.admit).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Admit Dana' })).toBeInTheDocument()
  })

  it('asks to confirm before removing a member', async () => {
    const service = fakeMembershipService({ members })
    renderSheet(service, { access: ADMIN })
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Bob' }))
    expect(service.remove).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Remove Bob' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Bob' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm remove Bob' }))
    await waitFor(() => expect(service.remove).toHaveBeenCalledWith('member-1'))
  })
})

describe('MembershipSheet: poking a friend', () => {
  const pokeTargets = [
    { id: 'u-bob', displayName: 'Bob', checkedInToday: false, pokedToday: false },
    { id: 'u-cara', displayName: 'Cara', checkedInToday: true, pokedToday: false },
    { id: 'u-dev', displayName: 'Dev', checkedInToday: false, pokedToday: true },
  ]

  it('offers Poke only next to a friend who has not checked in and was not poked today', async () => {
    renderSheet(fakeMembershipService({ pokeTargets }))
    expect(await screen.findByRole('button', { name: 'Poke Bob' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Poke Cara' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Poke Dev' })).not.toBeInTheDocument()
    expect(screen.getByText('Checked in')).toBeInTheDocument()
    expect(screen.getByText('Poked today')).toBeInTheDocument()
  })

  it('pokes through the service, reads again and confirms with a toast', async () => {
    const service = fakeMembershipService({ pokeTargets })
    renderSheet(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Poke Bob' }))
    await waitFor(() => expect(service.poke).toHaveBeenCalledWith('u-bob'))
    await waitFor(() => expect(service.listPokeTargets).toHaveBeenCalledTimes(2))
    expect(toast).toHaveBeenCalledWith('Poked. They have been told.')
  })

  it('gives a member no Remove button', async () => {
    renderSheet(fakeMembershipService({ pokeTargets }))
    await screen.findByRole('button', { name: 'Poke Bob' })
    expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument()
  })

  it('never offers the Ghost a Poke, and asks the database nothing about friends', async () => {
    const service = fakeMembershipService({
      pokeTargets,
      members: [{ id: 'u-bob', displayName: 'Bob' }],
    })
    renderSheet(service, { access: ADMIN })
    expect(await screen.findByRole('button', { name: 'Remove Bob' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Poke/ })).not.toBeInTheDocument()
    expect(service.listPokeTargets).not.toHaveBeenCalled()
  })

  it('shows a short safe message when a poke is refused', async () => {
    const service = fakeMembershipService({ pokeTargets })
    service.poke.mockRejectedValueOnce(
      new AppError('validation', { message: 'Already checked in.' }),
    )
    renderSheet(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Poke Bob' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Already checked in.')
  })
})

describe('MembershipSheet: keyboard', () => {
  it('closes on Escape', async () => {
    const { onOpenChange } = renderSheet()
    await screen.findByRole('dialog', { name: 'The circle' })
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
