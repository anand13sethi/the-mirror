import { describe, expect, it } from 'vitest'
import { bellRows } from './bell-rows'
import type { Notification, NotificationKind } from './types'

function row(id: string, kind: NotificationKind, readAt: string | null = null): Notification {
  return {
    id,
    kind,
    subjectId: `subject-${id}`,
    actorName: 'Bob',
    createdAt: '2026-12-20T10:00:00Z',
    readAt,
  }
}

describe('bellRows', () => {
  it('keeps every line when fewer than two posts are unread', () => {
    const list = [row('a', 'post'), row('b', 'reaction'), row('c', 'post', '2026-12-20T11:00:00Z')]
    const rows = bellRows(list)
    expect(rows.map((r) => r.ids)).toEqual([['a'], ['b'], ['c']])
    expect(rows.every((r) => r.groupedPosts === 0)).toBe(true)
  })

  it('folds unread posts into one line at the place of the newest', () => {
    const list = [
      row('a', 'post'),
      row('b', 'reaction'),
      row('c', 'post'),
      row('d', 'post', '2026-12-20T11:00:00Z'),
      row('e', 'post'),
    ]
    const rows = bellRows(list)
    expect(rows.map((r) => r.notification.id)).toEqual(['a', 'b', 'd'])
    expect(rows[0]).toMatchObject({ ids: ['a', 'c', 'e'], groupedPosts: 3 })
    expect(rows[1]).toMatchObject({ ids: ['b'], groupedPosts: 0 })
    expect(rows[2]).toMatchObject({ ids: ['d'], groupedPosts: 0 })
  })

  it('never folds other kinds together', () => {
    const rows = bellRows([row('a', 'reaction'), row('b', 'reaction'), row('c', 'comment')])
    expect(rows).toHaveLength(3)
  })
})
