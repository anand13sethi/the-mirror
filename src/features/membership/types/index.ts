/** A proposal is open (`pending`) until the votes decide it. */
export type ProposalStatus = 'pending' | 'approved' | 'rejected'

/**
 * Someone who signed up and is waiting for approval: a profile with no membership that is not an
 * admin. Only the display name is ever known here, never an email.
 */
export type WaitingAccount = {
  id: string
  displayName: string
  /** When the account signed up (ISO timestamp). Shown so members can spot unfamiliar sign-ups. */
  signedUpAt: string
  /** A member has already proposed them and the vote is still open. */
  hasPendingProposal: boolean
}

/** A proposal to admit a waiting account, with the votes so far (current members only). */
export type Proposal = {
  id: string
  candidateName: string
  /** Null if the proposer's account no longer exists. */
  proposerName: string | null
  status: ProposalStatus
  yesCount: number
  noCount: number
  /** How many yes votes admit them: more than half of the current members. */
  yesNeeded: number
  /** The caller's own vote; null if they have not voted (always null for the Ghost). */
  myVote: boolean | null
  /** Approved because the Ghost admitted them directly, so the vote counts do not apply. */
  admittedDirectly: boolean
}

/** A current member, listed for the Ghost so it can remove them. */
export type MemberSummary = {
  id: string
  displayName: string
}

/**
 * Another member, with what the Poke button needs. A member sees this for everyone but themselves:
 * whether they have saved today's (IST) check-in, and whether the viewer already poked them today.
 */
export type PokeTarget = MemberSummary & {
  checkedInToday: boolean
  pokedToday: boolean
}

/** One thing the person can do from the card. */
export type MembershipAction =
  | { type: 'propose'; candidateId: string }
  | { type: 'vote'; proposalId: string; yes: boolean }
  | { type: 'admit'; userId: string }
  | { type: 'remove'; userId: string }
  | { type: 'poke'; targetId: string }
