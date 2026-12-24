import { AppError } from '@/lib/errors'
import type { NotificationService } from './notification-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The bell and the form do not call it; this is a backstop. */
export const unconfiguredNotificationService: NotificationService = {
  listNotifications: unconfigured,
  countUnread: unconfigured,
  markAllRead: unconfigured,
  markRead: unconfigured,
  getPreferences: unconfigured,
  savePreferences: unconfigured,
}
