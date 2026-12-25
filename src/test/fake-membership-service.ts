import { vi } from 'vitest'
import type {
  MemberSummary,
  MembershipService,
  PokeTarget,
  Proposal,
  WaitingAccount,
} from '@/features/membership'

type Data = {
  waiting?: WaitingAccount[]
  proposals?: Proposal[]
  members?: MemberSummary[]
  pokeTargets?: PokeTarget[]
}

/** A controllable MembershipService for tests: it answers with `data`, and every call is a spy. */
export function fakeMembershipService({
  waiting = [],
  proposals = [],
  members = [],
  pokeTargets = [],
}: Data = {}) {
  return {
    listWaiting: vi.fn<MembershipService['listWaiting']>(() => Promise.resolve(waiting)),
    listProposals: vi.fn<MembershipService['listProposals']>(() => Promise.resolve(proposals)),
    listMembers: vi.fn<MembershipService['listMembers']>(() => Promise.resolve(members)),
    listPokeTargets: vi.fn<MembershipService['listPokeTargets']>(() =>
      Promise.resolve(pokeTargets),
    ),
    poke: vi.fn<MembershipService['poke']>(() => Promise.resolve()),
    propose: vi.fn<MembershipService['propose']>(() => Promise.resolve()),
    vote: vi.fn<MembershipService['vote']>(() => Promise.resolve('pending')),
    admit: vi.fn<MembershipService['admit']>(() => Promise.resolve()),
    remove: vi.fn<MembershipService['remove']>(() => Promise.resolve()),
  }
}
