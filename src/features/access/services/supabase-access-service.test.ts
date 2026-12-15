import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { supabaseAccessService } from './supabase-access-service'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ rpc }) }))

type Answers = { member?: unknown; admin?: unknown }

function answer({ member = false, admin = false }: Answers, errors: Answers = {}) {
  rpc.mockImplementation((name: string) => {
    if (name === 'is_member') return Promise.resolve({ data: member, error: errors.member ?? null })
    if (name === 'is_admin') return Promise.resolve({ data: admin, error: errors.admin ?? null })
    return Promise.reject(new Error(`unexpected rpc ${name}`))
  })
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseAccessService', () => {
  it('asks only is_member and is_admin, with no arguments', async () => {
    answer({})
    await supabaseAccessService.getAccess()
    expect(rpc.mock.calls.map((call) => call as unknown[])).toEqual([['is_member'], ['is_admin']])
  })

  it.each([
    [
      { member: true, admin: false },
      { isMember: true, isAdmin: false },
    ],
    [
      { member: false, admin: true },
      { isMember: false, isAdmin: true },
    ],
    [
      { member: false, admin: false },
      { isMember: false, isAdmin: false },
    ],
  ])('maps %j to %j', async (answers, expected) => {
    answer(answers)
    expect(await supabaseAccessService.getAccess()).toEqual(expected)
  })

  it.each([null, undefined, 'true', 1])('treats %j as "no" (fails closed)', async (value) => {
    answer({ member: value, admin: value })
    expect(await supabaseAccessService.getAccess()).toEqual({ isMember: false, isAdmin: false })
  })

  it('throws an AppError with safe copy when a call fails', async () => {
    answer({ member: true }, { member: { message: 'JWT secret detail', code: 'PGRST301' } })
    const failure = await supabaseAccessService.getAccess().catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('auth')
    expect((failure as AppError).message).not.toContain('secret')
  })

  it('does not let an admin-check failure turn into "not a member"', async () => {
    answer({ member: false }, { admin: { message: 'boom', status: 503 } })
    await expect(supabaseAccessService.getAccess()).rejects.toBeInstanceOf(AppError)
  })
})
