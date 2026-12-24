import type { Notification, NotificationPreferences } from '../types'

/**
 * The seam between the UI and the database for notifications and their preferences. Implementations
 * throw `AppError` with user-safe messages. The database decides what may be read and changed: a
 * member sees only their own notifications and preferences, and only the read flag can change.
 */
export type NotificationService = {
  /** The caller's newest notifications, at most 50. Members only. */
  listNotifications(): Promise<Notification[]>
  /** How many of the caller's notifications are unread (all of them, not only the 50 listed). */
  countUnread(): Promise<number>
  /** Marks every unread notification of the caller as read. */
  markAllRead(): Promise<void>
  /** Marks these notifications of the caller as read (the ones already read stay as they are). */
  markRead(ids: string[]): Promise<void>
  /** The caller's two preferences. A missing row means both are on. */
  getPreferences(userId: string): Promise<NotificationPreferences>
  /** Saves the caller's two preferences. */
  savePreferences(userId: string, preferences: NotificationPreferences): Promise<void>
}
