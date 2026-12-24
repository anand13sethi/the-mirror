import { AppError } from '@/lib/errors'
import type { MembershipService } from './membership-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The card does not call it; this is a backstop. */
export const unconfiguredMembershipService: MembershipService = {
  listWaiting: unconfigured,
  listProposals: unconfigured,
  listMembers: unconfigured,
  listPokeTargets: unconfigured,
  poke: unconfigured,
  propose: unconfigured,
  vote: unconfigured,
  admit: unconfigured,
  remove: unconfigured,
}
