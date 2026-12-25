import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { HomeCounts } from '@/features/home'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeHomeService } from '@/test/fake-home-service'
import { fakeMembershipService } from '@/test/fake-membership-service'
import { TestProviders } from '@/test/TestProviders'
import type { Proposal, WaitingAccount } from '../types'
import { MembershipNotice } from './MembershipNotice'

const waiting = (id: string, hasPendingProposal = false): WaitingAccount => ({
  id,
  displayName: `Person ${id}`,
  signedUpAt: '2026-12-15T13:10:00Z',
  hasPendingProposal,
})
const proposal = (id: string, over: Partial<Proposal> = {}): Proposal => ({
  id,
  candidateName: `Candidate ${id}`,
  proposerName: 'Alice',
  status: 'pending',
  yesCount: 0,
  noCount: 0,
  yesNeeded: 2,
  myVote: null,
  admittedDirectly: false,
  ...over,
})

function renderNotice(
  counts: Partial<HomeCounts> = {},
  service = fakeMembershipService(),
  access = MEMBER,
  isConfigured = true,
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const accessService = fakeAccessService(access)
  const home = fakeHomeService(counts)
  const view = render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={queryClient}
      isConfigured={isConfigured}
      accessService={accessService}
      membershipService={service}
      homeService={home}
    >
      <MembershipNotice />
    </TestProviders>,
  )
  return { service, home, accessService, queryClient, ...view }
}

describe('MembershipNotice', () => {
  it('renders nothing when nobody is waiting and there is nothing to vote on', async () => {
    const { home, queryClient, container } = renderNotice()
    await waitFor(() => expect(home.counts).toHaveBeenCalled())
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(container).toBeEmptyDOMElement()
  })

  it('says how many people are at the door and how many votes are open', async () => {
    renderNotice({ waiting: 2, openVotes: 1 })
    expect(await screen.findByText('2 people at the door. 1 vote open.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Review' })).toBeInTheDocument()
  })

  it('uses the singular for one person, and leaves out a missing half', async () => {
    renderNotice({ waiting: 1 })
    expect(await screen.findByText('1 person at the door.')).toBeInTheDocument()
  })

  it('shows only the votes when nobody is waiting', async () => {
    renderNotice({ openVotes: 2 })
    expect(await screen.findByText('2 votes open.')).toBeInTheDocument()
  })

  it('reads one count for the line, and no list until the sheet opens', async () => {
    const { service, home } = renderNotice(
      { waiting: 1, openVotes: 1 },
      fakeMembershipService({ waiting: [waiting('a')], proposals: [proposal('p1')] }),
    )
    await screen.findByText('1 person at the door. 1 vote open.')
    expect(home.counts).toHaveBeenCalledTimes(1)
    expect(service.listWaiting).not.toHaveBeenCalled()
    expect(service.listProposals).not.toHaveBeenCalled()
    expect(service.listMembers).not.toHaveBeenCalled()
  })

  it('shows the admin only the people waiting', async () => {
    renderNotice({ waiting: 1 }, undefined, ADMIN)
    expect(await screen.findByText('1 person at the door.')).toBeInTheDocument()
    expect(screen.queryByText(/vote/)).not.toBeInTheDocument()
  })

  it('shows nothing, and reads nothing, for someone who is not in the group', async () => {
    const { service, home, queryClient, container } = renderNotice(
      { waiting: 1 },
      undefined,
      NON_MEMBER,
    )
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(container).toBeEmptyDOMElement()
    expect(home.counts).not.toHaveBeenCalled()
    expect(service.listWaiting).not.toHaveBeenCalled()
    expect(service.listProposals).not.toHaveBeenCalled()
  })

  it('makes no calls when Supabase is not configured', () => {
    const { service, home, accessService, container } = renderNotice(
      { waiting: 1 },
      undefined,
      MEMBER,
      false,
    )
    expect(container).toBeEmptyDOMElement()
    expect(accessService.getAccess).not.toHaveBeenCalled()
    expect(home.counts).not.toHaveBeenCalled()
    for (const call of Object.values(service)) expect(call).not.toHaveBeenCalled()
  })

  it('shows nothing when the count cannot be read', async () => {
    const { home, queryClient, container } = renderNotice({ waiting: 1 })
    home.counts.mockRejectedValue(new Error('boom'))
    await waitFor(() => expect(queryClient.isFetching()).toBe(0))
    expect(container).toBeEmptyDOMElement()
  })

  it('opens the circle sheet from Review, reads the lists then, and gives focus back on Escape', async () => {
    const { service } = renderNotice(
      { waiting: 1 },
      fakeMembershipService({ waiting: [waiting('a')] }),
    )
    const user = userEvent.setup()
    const review = await screen.findByRole('button', { name: 'Review' })
    await user.click(review)
    expect(await screen.findByRole('dialog', { name: 'The circle' })).toBeInTheDocument()
    expect(await screen.findByText('Person a')).toBeInTheDocument()
    expect(service.listWaiting).toHaveBeenCalled()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(review).toHaveFocus()
  })

  it('shows names only, never an email', async () => {
    renderNotice({ waiting: 1 }, fakeMembershipService({ waiting: [waiting('a')] }))
    await screen.findByText('1 person at the door.')
    expect(document.body.textContent).not.toMatch(/@/)
  })
})
