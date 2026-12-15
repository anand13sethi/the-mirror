import { vi } from 'vitest'
import type { Access, AccessService } from '@/features/access'

export const MEMBER: Access = { isMember: true, isAdmin: false }
export const NON_MEMBER: Access = { isMember: false, isAdmin: false }
export const ADMIN: Access = { isMember: false, isAdmin: true }

/** A controllable AccessService for tests. It answers with `access`, or rejects with `error`. */
export function fakeAccessService(access: Access = MEMBER, error?: Error) {
  return {
    getAccess: vi.fn<AccessService['getAccess']>(() =>
      error ? Promise.reject(error) : Promise.resolve(access),
    ),
  }
}
