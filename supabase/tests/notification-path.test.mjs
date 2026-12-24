// @vitest-environment node
// Where a notification opens, and how a phone notification is tagged. The same table is written twice,
// once for the Edge Function (supabase/functions/send-push/message.ts) and once for the app's bell
// (src/features/notifications/notification-path.ts); this test fails when they drift, and pins the table
// documented in docs/features/notifications.md.
import { describe, expect, it } from 'vitest'
import { KINDS, pathFor, tagFor } from '../functions/send-push/message.ts'
import { notificationPath } from '../../src/features/notifications/notification-path.ts'
import { NOTIFICATION_KINDS } from '../../src/features/notifications/types/index.ts'

const SUBJECT = '00000000-0000-4000-8000-000000000001'

const EXPECTED = {
  reaction: `/post/${SUBJECT}`,
  comment: `/post/${SUBJECT}`,
  rating: `/post/${SUBJECT}`,
  post: `/post/${SUBJECT}`,
  thread_reply: `/post/${SUBJECT}`,
  mention: `/post/${SUBJECT}`,
  checkin_reminder: '/home?checkin=1',
  streak_risk: '/home?checkin=1',
  comeback: '/home?checkin=1',
  poke: '/home?checkin=1',
  weigh_in_reminder: '/progress?weighin=1',
  proposal: '/profile?circle=1',
  decision: '/profile?circle=1',
  weekly_report: '/home?report=1',
}

describe('the page a notification opens', () => {
  it('has an entry for every kind', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...KINDS].sort())
    expect([...NOTIFICATION_KINDS].sort()).toEqual([...KINDS].sort())
  })

  it.each(Object.entries(EXPECTED))('%s opens %s, in the function and in the app', (kind, path) => {
    // A subject id is only used by the kinds about a post.
    expect(pathFor(kind, SUBJECT)).toBe(path)
    expect(notificationPath(kind, SUBJECT)).toBe(path)
  })

  it('falls back to Home for a post kind with no usable post id', () => {
    for (const kind of ['reaction', 'comment', 'rating', 'post', 'thread_reply', 'mention']) {
      for (const subject of [null, 'not-a-uuid', '../../etc']) {
        expect(pathFor(kind, subject)).toBe('/home')
        expect(notificationPath(kind, subject)).toBe('/home')
      }
    }
  })

  it('never builds a path from anything but a UUID', () => {
    expect(pathFor('comment', `${SUBJECT}/../../evil`)).toBe('/home')
  })
})

describe('the tag of a phone notification', () => {
  it('is one per post for everything about that post, so repeats replace each other', () => {
    for (const kind of ['reaction', 'comment', 'rating', 'post', 'thread_reply', 'mention']) {
      expect(tagFor(kind, SUBJECT)).toBe(`post-${SUBJECT}`)
    }
  })

  it('is one per proposal for the proposal and its decision', () => {
    expect(tagFor('proposal', SUBJECT)).toBe(`proposal-${SUBJECT}`)
    expect(tagFor('decision', SUBJECT)).toBe(`proposal-${SUBJECT}`)
  })

  it('is the kind itself for the rest, so a new reminder replaces the old one', () => {
    for (const kind of [
      'checkin_reminder',
      'weigh_in_reminder',
      'weekly_report',
      'streak_risk',
      'comeback',
      'poke',
    ]) {
      expect(tagFor(kind, null)).toBe(kind)
    }
  })

  it('is never undefined, whatever the subject', () => {
    for (const kind of KINDS) {
      expect(tagFor(kind, null)).toBeTruthy()
      expect(tagFor(kind, 'junk')).toBeTruthy()
    }
  })
})
