import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { supabaseNotificationService } from './supabase-notification-service'

const from = vi.hoisted(() => vi.fn())
const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ from, rpc }) }))

/** A chainable query builder; awaiting it (at any point in the chain) yields `result`. */
function queryFor(result: unknown) {
  const chain: Record<string, unknown> = {}
  for (const name of ['select', 'is', 'eq', 'in', 'update', 'maybeSingle', 'upsert']) {
    chain[name] = vi.fn(() => chain)
  }
  chain.then = (resolve: (value: unknown) => void) => resolve(result)
  return chain
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseNotificationService.listNotifications', () => {
  it('reads the caller list through the database function and maps the fields', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: 'n1',
          kind: 'reaction',
          subject_id: 'p1',
          actor_id: 'u2',
          actor_name: 'Bob',
          created_at: '2026-12-15T10:00:00Z',
          read_at: null,
        },
      ],
      error: null,
    })
    expect(await supabaseNotificationService.listNotifications()).toEqual([
      {
        id: 'n1',
        kind: 'reaction',
        subjectId: 'p1',
        actorName: 'Bob',
        createdAt: '2026-12-15T10:00:00Z',
        readAt: null,
      },
    ])
    expect(rpc).toHaveBeenCalledWith('notification_list')
  })

  it('drops a kind this build does not know rather than showing the wrong words', async () => {
    rpc.mockResolvedValue({
      data: [
        {
          id: 'n1',
          kind: 'mystery',
          subject_id: null,
          actor_id: null,
          actor_name: null,
          created_at: '2026-12-15T10:00:00Z',
          read_at: null,
        },
        {
          id: 'n2',
          kind: 'decision',
          subject_id: null,
          actor_id: null,
          actor_name: null,
          created_at: '2026-12-15T10:00:00Z',
          read_at: null,
        },
      ],
      error: null,
    })
    const rows = await supabaseNotificationService.listNotifications()
    expect(rows.map((row) => row.id)).toEqual(['n2'])
  })

  it('reports a refused read as a safe error, never the server text', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'secret detail' } })
    const failure = await supabaseNotificationService.listNotifications().catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})

describe('supabaseNotificationService.countUnread', () => {
  it('counts the caller unread rows with a head query', async () => {
    const query = queryFor({ count: 3, error: null })
    from.mockReturnValue(query)
    expect(await supabaseNotificationService.countUnread()).toBe(3)
    expect(from).toHaveBeenCalledWith('notifications')
    expect(query.is).toHaveBeenCalledWith('read_at', null)
  })

  it('treats a missing count as zero', async () => {
    from.mockReturnValue(queryFor({ count: null, error: null }))
    expect(await supabaseNotificationService.countUnread()).toBe(0)
  })
})

describe('supabaseNotificationService.markAllRead', () => {
  it('calls the mark-read function, which only touches the caller rows', async () => {
    rpc.mockResolvedValue({ data: 2, error: null })
    await supabaseNotificationService.markAllRead()
    expect(rpc).toHaveBeenCalledWith('mark_notifications_read')
  })
})

describe('supabaseNotificationService.markRead', () => {
  it('marks only the named notifications, and only the ones still unread', async () => {
    const query = queryFor({ error: null })
    from.mockReturnValue(query)
    await supabaseNotificationService.markRead(['n1', 'n2'])
    expect(from).toHaveBeenCalledWith('notifications')
    expect(query.update).toHaveBeenCalledWith({
      read_at: expect.stringMatching(/^\d{4}-/) as string,
    })
    expect(query.in).toHaveBeenCalledWith('id', ['n1', 'n2'])
    expect(query.is).toHaveBeenCalledWith('read_at', null)
  })

  it('does nothing for an empty list', async () => {
    await supabaseNotificationService.markRead([])
    expect(from).not.toHaveBeenCalled()
  })

  it('never shows the server text when it is refused', async () => {
    from.mockReturnValue(queryFor({ error: { code: '42501', message: 'secret detail' } }))
    const failure = await supabaseNotificationService.markRead(['n1']).catch((e: unknown) => e)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})

describe('supabaseNotificationService preferences', () => {
  it('returns both on when the member has no row yet', async () => {
    from.mockReturnValue(queryFor({ data: null, error: null }))
    expect(await supabaseNotificationService.getPreferences('user-1')).toEqual({
      activity: true,
      nudges: true,
    })
  })

  it('reads only the two switches of the caller row', async () => {
    const query = queryFor({ data: { activity: false, nudges: true }, error: null })
    from.mockReturnValue(query)
    expect(await supabaseNotificationService.getPreferences('user-1')).toEqual({
      activity: false,
      nudges: true,
    })
    expect(from).toHaveBeenCalledWith('notification_preferences')
    expect(query.select).toHaveBeenCalledWith('activity, nudges')
    expect(query.eq).toHaveBeenCalledWith('user_id', 'user-1')
  })

  it('saves both switches with an upsert on the caller row', async () => {
    const query = queryFor({ data: null, error: null })
    from.mockReturnValue(query)
    await supabaseNotificationService.savePreferences('user-1', { activity: false, nudges: true })
    expect(query.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ user_id: 'user-1', activity: false, nudges: true }),
      { onConflict: 'user_id' },
    )
  })

  it('never shows the server text when a save is refused', async () => {
    from.mockReturnValue(
      queryFor({ data: null, error: { code: '42501', message: 'secret detail' } }),
    )
    const failure = await supabaseNotificationService
      .savePreferences('user-1', { activity: true, nudges: true })
      .catch((e: unknown) => e)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})
