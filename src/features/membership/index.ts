// Public entry of the membership feature: proposals and votes on Home. Who may do what is decided
// by the database (docs/database.md); the card only asks and shows names, never emails.
export { MembershipCard } from './components/MembershipCard'
export { MembershipServiceContext } from './hooks/membership-service-context'
export { membershipKeys } from './hooks/use-membership'
export type { MembershipService } from './services'
export type {
  MemberSummary,
  MembershipAction,
  Proposal,
  ProposalStatus,
  WaitingAccount,
} from './types'
