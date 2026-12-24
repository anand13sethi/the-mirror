import type { MemberSummary, PokeTarget, Proposal, ProposalStatus, WaitingAccount } from '../types'

/**
 * The seam between the UI and the database for membership by proposal and vote. Implementations
 * throw `AppError` with user-safe messages. The database decides who may do what; these calls just
 * ask.
 */
export type MembershipService = {
  /** Members and the Ghost only. */
  listWaiting(): Promise<WaitingAccount[]>
  /** Pending proposals first, then the most recent decided ones. Members and the Ghost only. */
  listProposals(): Promise<Proposal[]>
  /** The current members (the Ghost uses this to remove someone). */
  listMembers(): Promise<MemberSummary[]>
  /** The other members, with who has checked in today and who the caller already poked. Members only. */
  listPokeTargets(): Promise<PokeTarget[]>
  /** A member pokes a friend who has not checked in today, at most once a day per friend. */
  poke(targetId: string): Promise<void>
  /** A member proposes a waiting account. */
  propose(candidateId: string): Promise<void>
  /** A member votes, or changes their vote while the proposal is open. Returns the new status. */
  vote(proposalId: string, yes: boolean): Promise<ProposalStatus>
  /** The Ghost admits someone directly. */
  admit(userId: string): Promise<void>
  /** The Ghost removes a member. */
  remove(userId: string): Promise<void>
}
