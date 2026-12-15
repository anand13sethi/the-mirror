import { vi } from 'vitest'
import type { Profile, ProfileService } from '@/features/profile'

/** A controllable ProfileService for tests: it answers with `displayName`, and every call is a spy. */
export function fakeProfileService({
  displayName = 'Dana',
  memberSince = null,
}: { displayName?: string; memberSince?: string | null } = {}) {
  return {
    getProfile: vi.fn<ProfileService['getProfile']>((userId): Promise<Profile> =>
      Promise.resolve({ id: userId, displayName, memberSince }),
    ),
    updateDisplayName: vi.fn<ProfileService['updateDisplayName']>(() => Promise.resolve()),
  }
}
