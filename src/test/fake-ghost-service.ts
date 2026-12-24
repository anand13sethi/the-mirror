import { vi } from 'vitest'
import type {
  AdminActionEntry,
  GhostMember,
  GhostService,
  GhostWaitingAccount,
  MemberActivity,
  RecentPost,
} from '@/features/ghost'

type Data = {
  members?: GhostMember[]
  waiting?: GhostWaitingAccount[]
  posts?: RecentPost[]
  overview?: MemberActivity[]
  missedWeeks?: string[]
  actions?: AdminActionEntry[]
}

/** A controllable GhostService for tests: it answers with `data`, and every call is a spy. */
export function fakeGhostService({
  members = [],
  waiting = [],
  posts = [],
  overview = [],
  missedWeeks = [],
  actions = [],
}: Data = {}) {
  return {
    listMembers: vi.fn<GhostService['listMembers']>(() => Promise.resolve(members)),
    listWaiting: vi.fn<GhostService['listWaiting']>(() => Promise.resolve(waiting)),
    listRecentPosts: vi.fn<GhostService['listRecentPosts']>(() => Promise.resolve(posts)),
    listOverview: vi.fn<GhostService['listOverview']>(() => Promise.resolve(overview)),
    listMissedWeeks: vi.fn<GhostService['listMissedWeeks']>(() => Promise.resolve(missedWeeks)),
    listActions: vi.fn<GhostService['listActions']>(() => Promise.resolve(actions)),
    admit: vi.fn<GhostService['admit']>(() => Promise.resolve()),
    remove: vi.fn<GhostService['remove']>(() => Promise.resolve()),
    deletePost: vi.fn<GhostService['deletePost']>(() => Promise.resolve()),
    publishMissedReport: vi.fn<GhostService['publishMissedReport']>(() => Promise.resolve(true)),
  }
}
