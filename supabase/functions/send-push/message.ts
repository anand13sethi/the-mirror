// The words a phone shows for each notification. They name no member, carry no roast line and no
// number: a lock screen can be seen by anyone nearby. The app itself shows the full text.

/** The notification kinds (the same list as the database check). */
export const KINDS = [
  'reaction',
  'comment',
  'proposal',
  'decision',
  'weekly_report',
  'checkin_reminder',
  'weigh_in_reminder',
  'rating',
  'post',
  'thread_reply',
  'mention',
  'streak_risk',
  'comeback',
  'poke',
] as const

export type Kind = (typeof KINDS)[number]

const MESSAGES: Record<Kind, string> = {
  reaction: 'Someone reacted to your post.',
  comment: 'Someone commented on your post.',
  proposal: 'A new membership proposal is waiting for your vote.',
  decision: 'A membership proposal was decided.',
  weekly_report: "This week's report is ready.",
  checkin_reminder: 'Your daily check-in is due.',
  weigh_in_reminder: 'Your weekly weigh-in is due.',
  rating: 'Someone rated your post.',
  post: 'There is a new post in the group.',
  thread_reply: 'Someone replied in a conversation you joined.',
  mention: 'Someone mentioned you in a comment.',
  streak_risk: 'Your weekly targets still need some days.',
  comeback: 'It has been a few days. The group is waiting.',
  poke: 'A friend is nudging you to check in.',
}

export function isKind(value: unknown): value is Kind {
  return typeof value === 'string' && (KINDS as readonly string[]).includes(value)
}

export function messageFor(kind: Kind): string {
  return MESSAGES[kind]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The page a notification opens, for the phone and the bell alike. The app has the same table in
 * src/features/notifications/notification-path.ts; supabase/tests/notification-path.test.mjs fails when
 * they drift, and docs/features/notifications.md documents it. A kind about a post needs the post id.
 */
export function pathFor(kind: Kind, subjectId: string | null): string {
  switch (kind) {
    case 'reaction':
    case 'comment':
    case 'rating':
    case 'post':
    case 'thread_reply':
    case 'mention':
      return subjectId !== null && UUID.test(subjectId) ? `/post/${subjectId}` : '/home'
    case 'checkin_reminder':
    case 'streak_risk':
    case 'comeback':
    case 'poke':
      return '/home?checkin=1'
    case 'weigh_in_reminder':
      return '/progress?weighin=1'
    case 'proposal':
    case 'decision':
      return '/profile?circle=1'
    case 'weekly_report':
      return '/home?report=1'
  }
}

/**
 * The tag of a phone notification. Pushes with the same tag replace each other on the lock screen, so
 * three pushes about one post leave one line. A post, its reactions and its comments share a tag; a
 * proposal and its decision share one; every other kind has its own, so a new reminder replaces the
 * old one.
 */
export function tagFor(kind: Kind, subjectId: string | null): string {
  if (subjectId === null || !UUID.test(subjectId)) return kind
  const path = pathFor(kind, subjectId)
  if (path.startsWith('/post/')) return `post-${subjectId}`
  if (kind === 'proposal' || kind === 'decision') return `proposal-${subjectId}`
  return kind
}
