import { vi } from 'vitest'
import type { GhostMember, GhostService, GhostWaitingAccount, RecentPost } from '@/features/ghost'

type Data = {
  members?: GhostMember[]
  waiting?: GhostWaitingAccount[]
  posts?: RecentPost[]
}

/** A controllable GhostService for tests: it answers with `data`, and every call is a spy. */
export function fakeGhostService({ members = [], waiting = [], posts = [] }: Data = {}) {
  return {
    listMembers: vi.fn<GhostService['listMembers']>(() => Promise.resolve(members)),
    listWaiting: vi.fn<GhostService['listWaiting']>(() => Promise.resolve(waiting)),
    listRecentPosts: vi.fn<GhostService['listRecentPosts']>(() => Promise.resolve(posts)),
    admit: vi.fn<GhostService['admit']>(() => Promise.resolve()),
    remove: vi.fn<GhostService['remove']>(() => Promise.resolve()),
    deletePost: vi.fn<GhostService['deletePost']>(() => Promise.resolve()),
  }
}
