import { vi } from 'vitest'
import type { ComposerService } from '@/features/composer'

/** A controllable ComposerService for tests. Posting succeeds unless a test makes it fail. */
export function fakeComposerService() {
  return {
    createPost: vi.fn<ComposerService['createPost']>(() => Promise.resolve()),
    createPoll: vi.fn<ComposerService['createPoll']>(() => Promise.resolve()),
  }
}
