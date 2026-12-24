import { vi } from 'vitest'
import type { HomeCounts, HomeService } from '@/features/home'

const NONE: HomeCounts = { waiting: 0, openVotes: 0, pendingRatings: 0, unreadNotifications: 0 }

/** A controllable HomeService for tests: it answers with `counts`, and every call is a spy. */
export function fakeHomeService(counts: Partial<HomeCounts> = {}) {
  return {
    counts: vi.fn<HomeService['counts']>(() => Promise.resolve({ ...NONE, ...counts })),
  }
}
