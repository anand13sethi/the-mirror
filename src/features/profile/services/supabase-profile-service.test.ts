import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { NAME_REJECTED_MESSAGE, supabaseProfileService } from './supabase-profile-service'

const from = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ from }) }))

/** A chainable query builder; awaiting it (at any point in the chain) yields `result`. */
function queryFor(result: unknown) {
  const chain: Record<string, unknown> = {}
  for (const name of ['select', 'update', 'eq', 'maybeSingle']) {
    chain[name] = vi.fn(() => chain)
  }
  chain.then = (resolve: (value: unknown) => void) => resolve(result)
  return chain
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseProfileService.getProfile', () => {
  it('reads only the id and display name of the caller, and the date they joined', async () => {
    const profile = queryFor({ data: { id: 'user-1', display_name: 'Dana' }, error: null })
    const membership = queryFor({ data: { joined_at: '2026-10-05T09:00:00Z' }, error: null })
    from.mockReturnValueOnce(profile).mockReturnValueOnce(membership)
    expect(await supabaseProfileService.getProfile('user-1')).toEqual({
      id: 'user-1',
      displayName: 'Dana',
      memberSince: '2026-10-05T09:00:00Z',
    })
    expect(from).toHaveBeenNthCalledWith(1, 'profiles')
    expect(profile.select).toHaveBeenCalledWith('id, display_name')
    expect(profile.eq).toHaveBeenCalledWith('id', 'user-1')
    expect(from).toHaveBeenNthCalledWith(2, 'memberships')
    expect(membership.select).toHaveBeenCalledWith('joined_at')
    expect(membership.eq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('has no join date for someone who is not a member', async () => {
    from
      .mockReturnValueOnce(queryFor({ data: { id: 'user-1', display_name: 'Dana' }, error: null }))
      .mockReturnValueOnce(queryFor({ data: null, error: null }))
    expect((await supabaseProfileService.getProfile('user-1')).memberSince).toBeNull()
  })

  it('reports a missing profile as not found', async () => {
    from.mockReturnValue(queryFor({ data: null, error: null }))
    const failure = await supabaseProfileService.getProfile('user-1').catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('not_found')
  })
})

describe('supabaseProfileService.updateDisplayName', () => {
  it('updates only the display name of the caller', async () => {
    const query = queryFor({ data: [{ id: 'user-1' }], error: null })
    from.mockReturnValue(query)
    await supabaseProfileService.updateDisplayName('user-1', 'Dana Lee')
    expect(query.update).toHaveBeenCalledWith({ display_name: 'Dana Lee' })
    expect(query.eq).toHaveBeenCalledWith('id', 'user-1')
  })

  it('says so when the database rejects the name, with copy of our own', async () => {
    from.mockReturnValue(
      queryFor({ data: null, error: { code: '23514', message: 'profiles_display_name_check' } }),
    )
    const failure = await supabaseProfileService
      .updateDisplayName('user-1', '')
      .catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('validation')
    expect((failure as AppError).message).toBe(NAME_REJECTED_MESSAGE)
    expect((failure as AppError).message).not.toContain('profiles_display_name_check')
  })

  it('treats a write that matched no row as not found', async () => {
    from.mockReturnValue(queryFor({ data: [], error: null }))
    const failure = await supabaseProfileService
      .updateDisplayName('user-1', 'Dana')
      .catch((e: unknown) => e)
    expect((failure as AppError).code).toBe('not_found')
  })

  it('never shows the server text for other errors', async () => {
    from.mockReturnValue(
      queryFor({ data: null, error: { code: '42501', message: 'secret detail' } }),
    )
    const failure = await supabaseProfileService
      .updateDisplayName('user-1', 'Dana')
      .catch((e: unknown) => e)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})
