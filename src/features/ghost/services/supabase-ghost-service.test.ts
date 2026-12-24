import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { supabaseGhostService } from './supabase-ghost-service'

const rpc = vi.hoisted(() => vi.fn())
const from = vi.hoisted(() => vi.fn())
const storage = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ rpc, from, storage }) }))

/** A chainable query builder; awaiting it (at any point in the chain) yields `result`. */
function queryFor(result: unknown) {
  const chain: Record<string, unknown> = {}
  for (const name of ['select', 'order', 'limit', 'eq', 'delete']) {
    chain[name] = vi.fn(() => chain)
  }
  chain.then = (resolve: (value: unknown) => void) => resolve(result)
  return chain
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseGhostService reads', () => {
  it('maps members with the joined date and who admitted them', async () => {
    const query = queryFor({
      data: [
        {
          user_id: 'm1',
          joined_at: '2026-12-15T10:00:00Z',
          member: { display_name: 'Bob' },
          admitter: { display_name: 'Alice' },
        },
        { user_id: 'm2', joined_at: '2026-12-15T11:00:00Z', member: null, admitter: null },
      ],
      error: null,
    })
    from.mockReturnValue(query)
    expect(await supabaseGhostService.listMembers()).toEqual([
      {
        id: 'm1',
        displayName: 'Bob',
        joinedAt: '2026-12-15T10:00:00Z',
        admittedByName: 'Alice',
      },
      { id: 'm2', displayName: 'Member', joinedAt: '2026-12-15T11:00:00Z', admittedByName: null },
    ])
    expect(from).toHaveBeenCalledWith('memberships')
  })

  it('never selects an email for members', async () => {
    const query = queryFor({ data: [], error: null })
    from.mockReturnValue(query)
    await supabaseGhostService.listMembers()
    const selected = (query.select as ReturnType<typeof vi.fn>).mock.calls.flat().join(' ')
    expect(selected).not.toMatch(/email/i)
  })

  it('maps waiting accounts from the waiting_accounts function', async () => {
    rpc.mockReturnValue(
      Promise.resolve({
        data: [{ id: 'w1', display_name: 'Dana', created_at: '2026-12-15T09:00:00Z' }],
        error: null,
      }),
    )
    expect(await supabaseGhostService.listWaiting()).toEqual([
      { id: 'w1', displayName: 'Dana', signedUpAt: '2026-12-15T09:00:00Z' },
    ])
    expect(rpc).toHaveBeenCalledWith('waiting_accounts')
  })

  it('maps recent posts and treats an unknown kind as an update', async () => {
    from.mockReturnValue(
      queryFor({
        data: [
          {
            id: 'p1',
            kind: 'checkin',
            created_at: '2026-12-15T08:00:00Z',
            author: { display_name: 'Bob' },
          },
          { id: 'p2', kind: 'mystery', created_at: '2026-12-15T07:00:00Z', author: null },
        ],
        error: null,
      }),
    )
    expect(await supabaseGhostService.listRecentPosts()).toEqual([
      {
        id: 'p1',
        authorName: 'Bob',
        kind: 'checkin',
        createdAt: '2026-12-15T08:00:00Z',
        body: '',
        photoUrl: null,
      },
      {
        id: 'p2',
        authorName: 'Member',
        kind: 'update',
        createdAt: '2026-12-15T07:00:00Z',
        body: '',
        photoUrl: null,
      },
    ])
  })

  it('gives a photo post a signed thumbnail in one request, and keeps going if signing fails', async () => {
    const query = queryFor({
      data: [
        {
          id: 'p1',
          kind: 'showing_off',
          created_at: '2026-12-15T08:00:00Z',
          body: 'New haircut',
          photo_path: 'u1/a.webp',
          author: { display_name: 'Bob' },
        },
        {
          id: 'p2',
          kind: 'update',
          created_at: '2026-12-15T07:00:00Z',
          body: 'Ran',
          photo_path: null,
          author: { display_name: 'Cara' },
        },
      ],
      error: null,
    })
    from.mockReturnValue(query)
    const createSignedUrls = vi.fn(() =>
      Promise.resolve({
        data: [{ path: 'u1/a.webp', signedUrl: 'https://files.example.test/a', error: null }],
        error: null,
      }),
    )
    storage.from.mockReturnValue({ createSignedUrls })
    const posts = await supabaseGhostService.listRecentPosts()
    expect(createSignedUrls).toHaveBeenCalledExactlyOnceWith(['u1/a.webp'], 3600)
    expect(posts.map((post) => [post.body, post.photoUrl])).toEqual([
      ['New haircut', 'https://files.example.test/a'],
      ['Ran', null],
    ])
    expect(query.select).toHaveBeenCalledWith(expect.stringContaining('photo_path'))

    createSignedUrls.mockRejectedValueOnce(new Error('storage down'))
    const again = await supabaseGhostService.listRecentPosts()
    expect(again.map((post) => post.photoUrl)).toEqual([null, null])
  })

  it('maps the member overview from the admin function, with counts and dates only', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          user_id: 'm1',
          display_name: 'Hana',
          last_post_at: '2026-12-14T08:00:00Z',
          last_checkin_day: '2026-12-14',
          checkin_days_14: 9,
          notifications_on: true,
          push_enabled: false,
        },
      ],
      error: null,
    })
    expect(await supabaseGhostService.listOverview()).toEqual([
      {
        userId: 'm1',
        displayName: 'Hana',
        lastPostAt: '2026-12-14T08:00:00Z',
        lastCheckinDay: '2026-12-14',
        checkinDays14: 9,
        notificationsOn: true,
        pushEnabled: false,
      },
    ])
    expect(rpc).toHaveBeenCalledWith('ghost_member_overview')
  })

  it('lists missed weeks and the admin log, dropping log lines of an unknown kind', async () => {
    rpc.mockResolvedValue({ data: ['2026-11-09', '2026-11-02'], error: null })
    expect(await supabaseGhostService.listMissedWeeks()).toEqual(['2026-11-09', '2026-11-02'])
    expect(rpc).toHaveBeenCalledWith('ghost_missed_report_weeks')

    const query = queryFor({
      data: [
        {
          id: 'a1',
          action: 'admit',
          target: 'Dana',
          created_at: '2026-12-15T09:30:00Z',
          actor: { display_name: 'Ghost' },
        },
        {
          id: 'a2',
          action: 'mystery',
          target: 'x',
          created_at: '2026-12-15T09:00:00Z',
          actor: null,
        },
        {
          id: 'a3',
          action: 'delete_post',
          target: 'post by Erin',
          created_at: '2026-12-15T08:00:00Z',
          actor: null,
        },
      ],
      error: null,
    })
    from.mockReturnValue(query)
    expect(await supabaseGhostService.listActions()).toEqual([
      {
        id: 'a1',
        action: 'admit',
        target: 'Dana',
        createdAt: '2026-12-15T09:30:00Z',
        actorName: 'Ghost',
      },
      {
        id: 'a3',
        action: 'delete_post',
        target: 'post by Erin',
        createdAt: '2026-12-15T08:00:00Z',
        actorName: null,
      },
    ])
    expect(from).toHaveBeenCalledWith('admin_actions')
    expect(query.limit).toHaveBeenCalledWith(30)
  })
})

describe('supabaseGhostService changes', () => {
  it('admits and removes through the admin functions', async () => {
    rpc.mockReturnValue(Promise.resolve({ data: null, error: null }))
    await supabaseGhostService.admit('u1')
    await supabaseGhostService.remove('u2')
    expect(rpc.mock.calls).toEqual([
      ['admin_admit_member', { target: 'u1' }],
      ['admin_remove_member', { target: 'u2' }],
    ])
  })

  it('publishes a missed week through the admin wrapper, and says whether it was new', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null })
    expect(await supabaseGhostService.publishMissedReport('2026-11-02')).toBe(true)
    expect(rpc).toHaveBeenCalledWith('admin_publish_missed_report', { p_week: '2026-11-02' })
    rpc.mockResolvedValueOnce({ data: false, error: null })
    expect(await supabaseGhostService.publishMissedReport('2026-11-02')).toBe(false)
  })

  it('shows safe copy when publishing is refused', async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'only a finished week can be published', code: 'P0001' },
    })
    const failure = await supabaseGhostService
      .publishMissedReport('2026-12-28')
      .catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).message).not.toContain('finished week')
  })

  it('deletes a post by id and removes its photo from storage', async () => {
    const query = queryFor({ data: [{ photo_path: 'u1/photo.jpg' }], error: null })
    from.mockReturnValue(query)
    const remove = vi.fn(() => Promise.resolve({ data: [], error: null }))
    storage.from.mockReturnValue({ remove })
    await supabaseGhostService.deletePost('p1')
    expect(from).toHaveBeenCalledWith('posts')
    expect(query.eq).toHaveBeenCalledWith('id', 'p1')
    expect(storage.from).toHaveBeenCalledWith('post-photos')
    expect(remove).toHaveBeenCalledWith(['u1/photo.jpg'])
  })

  it('deletes a text post without touching storage', async () => {
    from.mockReturnValue(queryFor({ data: [{ photo_path: null }], error: null }))
    await supabaseGhostService.deletePost('p2')
    expect(storage.from).not.toHaveBeenCalled()
  })

  it('says a post is already gone when nothing was deleted', async () => {
    from.mockReturnValue(queryFor({ data: [], error: null }))
    const failure = await supabaseGhostService.deletePost('p1').catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).message).toBe('That post is already gone.')
  })

  it('shows safe copy, never the raw text, when the database refuses an admission', async () => {
    rpc.mockReturnValue(
      Promise.resolve({
        data: null,
        error: { code: '23514', message: 'an admin cannot be a member' },
      }),
    )
    const failure = await supabaseGhostService.admit('u1').catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('validation')
    expect((failure as AppError).message).toBe(
      "Something in that doesn't look right. Check it and try again.",
    )
    expect((failure as AppError).message).not.toContain('admin cannot be a member')
  })

  it('throws safe copy, never the server text', async () => {
    rpc.mockReturnValue(
      Promise.resolve({ data: null, error: { message: 'secret detail', code: '42501' } }),
    )
    const failure = await supabaseGhostService.remove('u2').catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})
