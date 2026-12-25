import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { ProposalStatus } from '../types'
import type { MembershipService } from './membership-service'

function toStatus(value: string): ProposalStatus {
  return value === 'approved' || value === 'rejected' ? value : 'pending'
}

/**
 * Every call goes through a `security definer` function that checks the caller itself, or reads a
 * table that row level security limits to members and the Ghost. No call returns an email, and
 * nothing reads `proposal_votes` (individual votes are secret; the functions return counts only).
 */
export const supabaseMembershipService: MembershipService = {
  async listWaiting() {
    try {
      const { data, error } = await getSupabase().rpc('waiting_accounts')
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: row.id,
        displayName: row.display_name,
        signedUpAt: row.created_at,
        hasPendingProposal: row.has_pending_proposal,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listProposals() {
    try {
      const { data, error } = await getSupabase().rpc('membership_proposal_list')
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: row.id,
        candidateName: row.candidate_name,
        proposerName: row.proposer_name,
        status: toStatus(row.status),
        yesCount: row.yes_count,
        noCount: row.no_count,
        yesNeeded: row.yes_needed,
        myVote: row.my_vote,
        admittedDirectly: row.admitted_directly,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listMembers() {
    try {
      const { data, error } = await getSupabase()
        .from('memberships')
        .select('user_id, profile:profiles!memberships_user_id_fkey(display_name)')
        .order('joined_at')
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: row.user_id,
        displayName: row.profile?.display_name ?? 'Member',
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listPokeTargets() {
    try {
      const { data, error } = await getSupabase().rpc('poke_targets')
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: row.id,
        displayName: row.display_name,
        checkedInToday: row.checked_in_today,
        pokedToday: row.poked_today,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async poke(targetId) {
    try {
      const { error } = await getSupabase().rpc('poke', { target: targetId })
      if (error) throw error
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error ? error.code : null
      // The two refusals a person can cause by being a little late: say what happened.
      if (code === '23514') {
        throw new AppError('validation', {
          message: "They've already checked in today. Nothing left to nag.",
          cause: error,
        })
      }
      if (code === '23505') {
        throw new AppError('validation', {
          message: 'You already poked them today. Once a day, that is the rule.',
          cause: error,
        })
      }
      throw toAppError(error)
    }
  },

  async propose(candidateId) {
    try {
      const { error } = await getSupabase().rpc('propose_member', { candidate: candidateId })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async vote(proposalId, yes) {
    try {
      const { data, error } = await getSupabase().rpc('vote_on_proposal', {
        proposal: proposalId,
        yes,
      })
      if (error) throw error
      return toStatus(data)
    } catch (error) {
      throw toAppError(error)
    }
  },

  async admit(userId) {
    try {
      const { error } = await getSupabase().rpc('admin_admit_member', { target: userId })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async remove(userId) {
    try {
      const { error } = await getSupabase().rpc('admin_remove_member', { target: userId })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },
}
