// DRAFT COPY: owner to approve
//
// Every line of notification copy in the app: the bell, its panel, and each notification. The tone
// is always roast: short, playful, and never cruel. Nothing here is ever about anyone's body shape,
// and nothing mentions an email or a real name. The only name used is the display name the database
// already gives (the actor's). Approve or edit these lines before they ship.

import type { NotificationKind } from './types'

/** Used when the actor's display name is not known. */
const SOMEONE = 'Someone'

const LINES: Record<NotificationKind, (actor: string) => string> = {
  reaction: (who) => `${who} reacted to your post. Clearly you're doing something right.`,
  comment: (who) => `${who} commented on your post. Reply before they get smug about it.`,
  proposal: (who) => `${who} put someone up for a vote. Choose wisely, or at least loudly.`,
  decision: () => 'Your nomination has been decided. Check Home, brave soul.',
  weekly_report: () => "This week's report is up. No hiding from it now.",
  checkin_reminder: () =>
    "It's 10 PM and today's check-in is still blank. Don't make us send a search party.",
  // Owner to approve this line: it is the one that nags about the scale.
  weigh_in_reminder: () =>
    "Monday, 8 AM. This week's entry is still empty, and the scale will not log itself.",
}

/** The line shown for one notification. `actorName` is the display name, or null. */
export function notificationCopy(kind: NotificationKind, actorName: string | null): string {
  const who = actorName?.trim() ? actorName.trim() : SOMEONE
  return LINES[kind](who)
}

/** The bell and its panel. */
export const BELL_COPY = {
  label: 'Notifications',
  title: 'Notifications',
  empty: 'All quiet. Suspiciously quiet.',
  markAllRead: 'Mark all as read',
  markedAllRead: 'Everything is read. Look at you, being responsible.',
  unread: 'Unread',
  loading: 'Loading your notifications…',
  loadFailed: "Your notifications couldn't be loaded",
  retry: 'Try again',
}
