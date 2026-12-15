import { describe, expect, it } from 'vitest'
import { linesFor, notificationCopy } from './copy'
import { NOTIFICATION_KINDS, type NotificationKind } from './types'

describe('notification copy', () => {
  it.each(NOTIFICATION_KINDS)('%s has at least ten roast lines', (kind) => {
    expect(new Set(linesFor(kind)).size).toBeGreaterThanOrEqual(10)
  })

  it('knows every kind, including the rating kind', () => {
    expect(NOTIFICATION_KINDS).toContain('rating')
  })

  it('shows the same line for the same notification every time', () => {
    const first = notificationCopy('reaction', 'Bob', 'notification-1')
    expect(notificationCopy('reaction', 'Bob', 'notification-1')).toBe(first)
  })

  it('picks different lines across notifications, at random', () => {
    const shown = new Set<string>()
    for (let i = 0; i < 200; i += 1) {
      shown.add(notificationCopy('comment', 'Cara', `id-${i}`))
    }
    // Eleven lines and two hundred ids: almost every line should come up.
    expect(shown.size).toBeGreaterThanOrEqual(8)
  })

  it('puts the actor name in, and says Someone when there is no name', () => {
    const copy = (kind: NotificationKind, name: string | null) =>
      notificationCopy(kind, name, 'fixed')
    const withName = copy('rating', 'Dev')
    expect(withName).toContain('Dev')
    expect(withName).not.toContain('{who}')
    expect(copy('rating', '   ')).toContain('Someone')
    expect(copy('rating', null)).toContain('Someone')
  })

  it('never writes the placeholder into the line, for any kind', () => {
    for (const kind of NOTIFICATION_KINDS) {
      expect(notificationCopy(kind, 'Ann', 'x')).not.toContain('{who}')
    }
  })

  it('does not mention anyone’s body shape', () => {
    const banned = /\b(fat|thin|skinny|weight loss|belly|body shape|flab)\b/i
    for (const kind of NOTIFICATION_KINDS) {
      for (const line of linesFor(kind)) {
        expect(line).not.toMatch(banned)
      }
    }
  })
})
