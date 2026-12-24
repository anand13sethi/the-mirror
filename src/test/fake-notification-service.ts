import { vi } from 'vitest'
import type {
  Notification,
  NotificationPreferences,
  NotificationService,
} from '@/features/notifications'

type Data = {
  notifications?: Notification[]
  preferences?: NotificationPreferences
}

/**
 * A controllable NotificationService for tests. It keeps the notifications and preferences in memory:
 * marking everything read changes the unread count, and saving changes what is read back. Every call
 * is a spy.
 */
export function fakeNotificationService({
  notifications = [],
  preferences = { activity: true, nudges: true },
}: Data = {}) {
  let rows = notifications
  let saved = preferences
  return {
    listNotifications: vi.fn<NotificationService['listNotifications']>(() => Promise.resolve(rows)),
    countUnread: vi.fn<NotificationService['countUnread']>(() =>
      Promise.resolve(rows.filter((row) => row.readAt === null).length),
    ),
    markAllRead: vi.fn<NotificationService['markAllRead']>(() => {
      const now = new Date().toISOString()
      rows = rows.map((row) => (row.readAt === null ? { ...row, readAt: now } : row))
      return Promise.resolve()
    }),
    markRead: vi.fn<NotificationService['markRead']>((ids) => {
      const now = new Date().toISOString()
      rows = rows.map((row) =>
        ids.includes(row.id) && row.readAt === null ? { ...row, readAt: now } : row,
      )
      return Promise.resolve()
    }),
    getPreferences: vi.fn<NotificationService['getPreferences']>(() => Promise.resolve(saved)),
    savePreferences: vi.fn<NotificationService['savePreferences']>((_userId, next) => {
      saved = next
      return Promise.resolve()
    }),
  }
}
