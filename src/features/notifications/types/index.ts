/** Every kind of notification the database can write. */
export const NOTIFICATION_KINDS = [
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

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

/**
 * One notification for the signed-in member. The actor is a display name, never an email. Reminders
 * and decisions have no actor, so `actorName` is null for them.
 */
export type Notification = {
  id: string
  kind: NotificationKind
  subjectId: string | null
  actorName: string | null
  createdAt: string
  readAt: string | null
}

/** The two switches on the profile page. Both default to on. */
export type NotificationPreferences = {
  /** Group posts and milestones. */
  activity: boolean
  /** Reminders for your commitments. */
  nudges: boolean
}

export const DEFAULT_PREFERENCES: NotificationPreferences = { activity: true, nudges: true }

export function isNotificationKind(value: string): value is NotificationKind {
  return (NOTIFICATION_KINDS as readonly string[]).includes(value)
}
