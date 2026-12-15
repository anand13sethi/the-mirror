import { vi } from 'vitest'
import type {
  MemberSummary,
  MembershipService,
  Proposal,
  WaitingAccount,
} from '@/features/membership'

type Data = {
  waiting?: WaitingAccount[]
  proposals?: Proposal[]
  members?: MemberSummary[]
}

/** A controllable MembershipService for tests: it answers with `data`, and every call is a spy. */
export function fakeMembershipService({ waiting = [], proposals = [], members = [] }: Data = {}) {
  return {
    listWaiting: vi.fn<MembershipService['listWaiting']>(() => Promise.resolve(waiting)),
    listProposals: vi.fn<MembershipService['listProposals']>(() => Promise.resolve(proposals)),
    listMembers: vi.fn<MembershipService['listMembers']>(() => Promise.resolve(members)),
    propose: vi.fn<MembershipService['propose']>(() => Promise.resolve()),
    vote: vi.fn<MembershipService['vote']>(() => Promise.resolve('pending')),
    admit: vi.fn<MembershipService['admit']>(() => Promise.resolve()),
    remove: vi.fn<MembershipService['remove']>(() => Promise.resolve()),
  }
}
