import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { supabaseMembershipService } from './supabase-membership-service'

const rpc = vi.hoisted(() => vi.fn())
const order = vi.hoisted(() => vi.fn())
const select = vi.hoisted(() => vi.fn(() => ({ order })))
const from = vi.hoisted(() => vi.fn(() => ({ select })))
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ rpc, from }) }))

const ok = (data: unknown = null) => Promise.resolve({ data, error: null })

beforeEach(() => {
  vi.resetAllMocks()
  select.mockImplementation(() => ({ order }))
  from.mockImplementation(() => ({ select }))
})

describe('supabaseMembershipService', () => {
  it('maps waiting accounts', async () => {
    rpc.mockReturnValue(
      ok([
        {
          id: 'a',
          display_name: 'Dana',
          created_at: '2026-12-15T00:00:00Z',
          has_pending_proposal: true,
        },
      ]),
    )
    expect(await supabaseMembershipService.listWaiting()).toEqual([
      {
        id: 'a',
        displayName: 'Dana',
        signedUpAt: '2026-12-15T00:00:00Z',
        hasPendingProposal: true,
      },
    ])
    expect(rpc).toHaveBeenCalledWith('waiting_accounts')
  })

  it('maps proposals and treats an unknown status as pending', async () => {
    rpc.mockReturnValue(
      ok([
        {
          id: 'p',
          candidate_name: 'Dana',
          proposer_name: null,
          status: 'rejected',
          yes_count: 1,
          no_count: 2,
          yes_needed: 3,
          my_vote: false,
          created_at: '2026-12-15T00:00:00Z',
          decided_at: null,
          admitted_directly: true,
        },
        {
          id: 'q',
          candidate_name: 'Eli',
          proposer_name: 'Alice',
          status: 'something else',
          yes_count: 0,
          no_count: 0,
          yes_needed: 2,
          my_vote: null,
          created_at: '2026-12-15T00:00:00Z',
          decided_at: null,
          admitted_directly: false,
        },
      ]),
    )
    expect(await supabaseMembershipService.listProposals()).toEqual([
      {
        id: 'p',
        candidateName: 'Dana',
        proposerName: null,
        status: 'rejected',
        yesCount: 1,
        noCount: 2,
        yesNeeded: 3,
        myVote: false,
        admittedDirectly: true,
      },
      {
        id: 'q',
        candidateName: 'Eli',
        proposerName: 'Alice',
        status: 'pending',
        yesCount: 0,
        noCount: 0,
        yesNeeded: 2,
        myVote: null,
        admittedDirectly: false,
      },
    ])
    expect(rpc).toHaveBeenCalledWith('membership_proposal_list')
  })

  it('reads members with their names only', async () => {
    order.mockReturnValue(
      ok([
        { user_id: 'm1', profile: { display_name: 'Bob' } },
        { user_id: 'm2', profile: null },
      ]),
    )
    expect(await supabaseMembershipService.listMembers()).toEqual([
      { id: 'm1', displayName: 'Bob' },
      { id: 'm2', displayName: 'Member' },
    ])
    expect(from).toHaveBeenCalledWith('memberships')
    expect(JSON.stringify(select.mock.calls)).not.toMatch(/mail/)
  })

  it('calls the functions with the right arguments', async () => {
    rpc.mockReturnValue(ok('approved'))
    await supabaseMembershipService.propose('c1')
    expect(await supabaseMembershipService.vote('p1', true)).toBe('approved')
    await supabaseMembershipService.admit('u1')
    await supabaseMembershipService.remove('u2')
    expect(rpc.mock.calls).toEqual([
      ['propose_member', { candidate: 'c1' }],
      ['vote_on_proposal', { proposal: 'p1', yes: true }],
      ['admin_admit_member', { target: 'u1' }],
      ['admin_remove_member', { target: 'u2' }],
    ])
  })

  it('throws an AppError with safe copy, never the server text', async () => {
    rpc.mockReturnValue(
      Promise.resolve({ data: null, error: { message: 'secret detail', code: '42501' } }),
    )
    const failure = await supabaseMembershipService.propose('c1').catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })

  it('maps the friends a member can poke', async () => {
    rpc.mockReturnValue(
      ok([{ id: 'u1', display_name: 'Bob', checked_in_today: false, poked_today: true }]),
    )
    expect(await supabaseMembershipService.listPokeTargets()).toEqual([
      { id: 'u1', displayName: 'Bob', checkedInToday: false, pokedToday: true },
    ])
    expect(rpc).toHaveBeenCalledWith('poke_targets')
  })

  it('pokes through the poke function', async () => {
    rpc.mockReturnValue(ok())
    await supabaseMembershipService.poke('u1')
    expect(rpc).toHaveBeenCalledWith('poke', { target: 'u1' })
  })

  it('says what happened when the friend already checked in, or was already poked', async () => {
    rpc.mockReturnValueOnce(
      Promise.resolve({ data: null, error: { code: '23514', message: 'secret detail' } }),
    )
    const late = await supabaseMembershipService.poke('u1').catch((e: unknown) => e)
    expect((late as AppError).message).toMatch(/already checked in/)
    expect((late as AppError).message).not.toContain('secret')

    rpc.mockReturnValueOnce(
      Promise.resolve({ data: null, error: { code: '23505', message: 'secret detail' } }),
    )
    const twice = await supabaseMembershipService.poke('u1').catch((e: unknown) => e)
    expect((twice as AppError).message).toMatch(/already poked/)
  })

  it('shows the usual safe message for any other refusal', async () => {
    rpc.mockReturnValueOnce(
      Promise.resolve({ data: null, error: { code: '42501', message: 'secret detail' } }),
    )
    const failure = await supabaseMembershipService.poke('u1').catch((e: unknown) => e)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})
