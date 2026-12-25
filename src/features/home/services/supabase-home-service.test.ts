import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { supabaseHomeService } from './supabase-home-service'

type Result = { data: unknown; error: unknown }

const mocks = vi.hoisted(() => ({ rpc: vi.fn<(name: string) => Promise<Result>>() }))
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ rpc: mocks.rpc }) }))

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseHomeService', () => {
  it('reads the four numbers with one call and maps them to app names', async () => {
    mocks.rpc.mockResolvedValue({
      data: [{ waiting_count: 2, open_vote_count: 1, pending_rating_count: 3, unread_count: 4 }],
      error: null,
    })
    expect(await supabaseHomeService.counts()).toEqual({
      waiting: 2,
      openVotes: 1,
      pendingRatings: 3,
      unreadNotifications: 4,
    })
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
    expect(mocks.rpc).toHaveBeenCalledWith('home_counts')
  })

  it('refuses an answer with no row, with a safe message', async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null })
    const failure = await supabaseHomeService.counts().catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('unknown')
  })

  it('turns a refused read into a safe AppError, never the server text', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'not a member of this group' },
    })
    const failure = await supabaseHomeService.counts().catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).message).not.toMatch(/not a member/)
  })
})
