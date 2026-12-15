import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeMembershipService } from '@/test/fake-membership-service'
import { TestProviders } from '@/test/TestProviders'
import type { Proposal, WaitingAccount } from '../types'
import { MembershipCard } from './MembershipCard'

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
  myVote: true,
  admittedDirectly: false,
}

type Options = {
  access?: typeof MEMBER
  accessError?: Error
  isConfigured?: boolean
}

function renderCard(service = fakeMembershipService(), options: Options = {}) {
  const { access = MEMBER, accessError, isConfigured = true } = options
  const accessService = fakeAccessService(access, accessError)
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={accessService}
      membershipService={service}
    >
      <MembershipCard />
    </TestProviders>,
  )
  return { service, accessService }
}

describe('MembershipCard', () => {
  it('shows the empty state and calls nothing when Supabase is not configured', () => {
    const { service, accessService } = renderCard(undefined, { isConfigured: false })
    expect(screen.getByRole('heading', { level: 2, name: 'Membership' })).toBeInTheDocument()
    expect(screen.getByText('Proposals and votes will show here.')).toBeInTheDocument()
    expect(accessService.getAccess).not.toHaveBeenCalled()
    for (const call of Object.values(service)) expect(call).not.toHaveBeenCalled()
  })

  it('shows a loading state, then an empty state when nobody is waiting', async () => {
    renderCard()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(await screen.findByText(/No one is waiting for approval/)).toBeInTheDocument()
  })

  it('does not read anything for someone who is not in the group', async () => {
    const { service } = renderCard(undefined, { access: NON_MEMBER })
    expect(await screen.findByText('Proposals and votes will show here.')).toBeInTheDocument()
    expect(service.listWaiting).not.toHaveBeenCalled()
    expect(service.listProposals).not.toHaveBeenCalled()
  })

  it('shows the names of waiting accounts to a member, with a Propose button for each', async () => {
    renderCard(fakeMembershipService({ waiting: [DANA, ELI] }))
    expect(await screen.findByText('Dana')).toBeInTheDocument()
    expect(screen.getByText('Eli')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Propose Dana' })).toBeInTheDocument()
    // Eli already has an open proposal: no second Propose button, just a mark.
    expect(screen.queryByRole('button', { name: 'Propose Eli' })).not.toBeInTheDocument()
    expect(screen.getByText('Proposed')).toBeInTheDocument()
  })

  it('shows when each waiting account signed up, and never an email', async () => {
    renderCard(fakeMembershipService({ waiting: [DANA] }))
    const time = await screen.findByText(/^Signed up /)
    expect(time.closest('time')).toHaveAttribute('datetime', '2026-12-15T13:10:00Z')
    expect(document.body.textContent).not.toMatch(/@/)
  })

  it('proposes the chosen account through the service', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    renderCard(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Propose Dana' }))
    await waitFor(() => expect(service.propose).toHaveBeenCalledWith('waiting-1'))
    // The lists are read again afterwards.
    await waitFor(() => expect(service.listWaiting).toHaveBeenCalledTimes(2))
  })

  it('shows proposals with who proposed, the counts, and Yes and No buttons', async () => {
    const service = fakeMembershipService({ proposals: [OPEN] })
    renderCard(service)
    expect(await screen.findByRole('heading', { level: 3, name: 'Proposals' })).toBeInTheDocument()
    expect(screen.getByText('Eli')).toBeInTheDocument()
    expect(screen.getByText(/Proposed by Alice · Yes 1 · No 2/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Vote yes for Eli' }))
    await waitFor(() => expect(service.vote).toHaveBeenCalledWith('proposal-1', true))
    await userEvent.click(screen.getByRole('button', { name: 'Vote no for Eli' }))
    await waitFor(() => expect(service.vote).toHaveBeenCalledWith('proposal-1', false))
  })

  it('marks the voter’s own vote', async () => {
    renderCard(fakeMembershipService({ proposals: [{ ...OPEN, myVote: false }] }))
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
    renderCard(fakeMembershipService({ proposals: [DONE] }))
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Recent decisions' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Admitted')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vote yes for Fay' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Vote no for Fay' })).toBeDisabled()
  })

  it('labels a direct admission "Admitted by an admin", not "Admitted"', async () => {
    renderCard(
      fakeMembershipService({
        proposals: [{ ...DONE, yesCount: 1, noCount: 0, admittedDirectly: true }],
      }),
    )
    expect(await screen.findByText('Admitted by an admin')).toBeInTheDocument()
    expect(screen.queryByText('Admitted')).not.toBeInTheDocument()
  })

  it('gives a member no Admit or Remove buttons', async () => {
    renderCard(
      fakeMembershipService({ waiting: [DANA], members: [{ id: 'm1', displayName: 'Bob' }] }),
    )
    await screen.findByText('Dana')
    expect(screen.queryByRole('button', { name: /admit/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
  })

  describe('as the Ghost', () => {
    const members = [{ id: 'member-1', displayName: 'Bob' }]

    it('shows Admit and Remove, no Propose and no vote buttons', async () => {
      const service = fakeMembershipService({ waiting: [DANA], proposals: [OPEN], members })
      renderCard(service, { access: ADMIN })
      expect(await screen.findByRole('button', { name: 'Admit Dana' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Remove Bob' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /propose/i })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /vote/i })).not.toBeInTheDocument()
      expect(screen.getByText(/Yes 1 · No 2/)).toBeInTheDocument()
    })

    it('admits through the service', async () => {
      const service = fakeMembershipService({ waiting: [DANA] })
      renderCard(service, { access: ADMIN })
      await userEvent.click(await screen.findByRole('button', { name: 'Admit Dana' }))
      await waitFor(() => expect(service.admit).toHaveBeenCalledWith('waiting-1'))
    })

    it('asks to confirm before removing a member', async () => {
      const service = fakeMembershipService({ members })
      renderCard(service, { access: ADMIN })
      await userEvent.click(await screen.findByRole('button', { name: 'Remove Bob' }))
      expect(service.remove).not.toHaveBeenCalled()
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(screen.getByRole('button', { name: 'Remove Bob' })).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Remove Bob' }))
      await userEvent.click(screen.getByRole('button', { name: 'Confirm remove Bob' }))
      await waitFor(() => expect(service.remove).toHaveBeenCalledWith('member-1'))
    })
  })

  it('shows no email anywhere', async () => {
    renderCard(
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

  it('shows a short safe message when an action fails, never the server text', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    service.propose.mockRejectedValue(
      new AppError('validation', { cause: new Error('duplicate key value violates unique index') }),
    )
    renderCard(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Propose Dana' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Something in that doesn't look right")
    expect(alert).not.toHaveTextContent(/duplicate key|unique index/)
  })

  it('shows a safe message, with a retry, when the lists cannot be read', async () => {
    const service = fakeMembershipService({ waiting: [DANA] })
    service.listProposals.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderCard(service)
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't reach the server")
    expect(screen.queryByText(/socket hang up/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Dana')).toBeInTheDocument()
  })

  it('shows a safe message when the access check fails', async () => {
    renderCard(undefined, { accessError: new AppError('auth') })
    expect(await screen.findByRole('alert')).toHaveTextContent('You need to sign in')
  })
})
