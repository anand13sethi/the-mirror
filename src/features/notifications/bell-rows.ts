import type { Notification } from './types'

/**
 * One line in the bell: a notification, or several unread "new post" notifications folded into one.
 * `ids` is every notification the line stands for; opening the line marks all of them read.
 */
export type BellRow = {
  notification: Notification
  ids: string[]
  /** How many unread posts this line stands for. 0 for an ordinary line. */
  groupedPosts: number
}

/**
 * The bell's lines, newest first. Two or more unread `post` notifications become one line at the place
 * of the newest, so a busy day reads "3 new posts" and not three lines. Read ones, and every other
 * kind, stay as they are.
 */
export function bellRows(notifications: Notification[]): BellRow[] {
  const unreadPosts = notifications.filter((n) => n.kind === 'post' && n.readAt === null)
  const ordinary = (notification: Notification): BellRow => ({
    notification,
    ids: [notification.id],
    groupedPosts: 0,
  })
  if (unreadPosts.length < 2) return notifications.map(ordinary)

  const newest = unreadPosts[0]
  const rows: BellRow[] = []
  for (const notification of notifications) {
    if (!unreadPosts.includes(notification)) {
      rows.push(ordinary(notification))
    } else if (notification === newest) {
      rows.push({
        notification,
        ids: unreadPosts.map((n) => n.id),
        groupedPosts: unreadPosts.length,
      })
    }
  }
  return rows
}
