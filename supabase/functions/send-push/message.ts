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
}

export function isKind(value: unknown): value is Kind {
  return typeof value === 'string' && (KINDS as readonly string[]).includes(value)
}

export function messageFor(kind: Kind): string {
  return MESSAGES[kind]
}
