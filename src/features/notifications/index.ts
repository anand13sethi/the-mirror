// Public entry of the notifications feature: the topbar bell, the preferences switches, and the
// seams the tests use. Notifications are in-app only; no email and no push (see
// docs/features/notifications.md).
export { NotificationBell } from './components/NotificationBell'
export { NotificationPreferencesForm } from './components/NotificationPreferencesForm'
export { NotificationServiceContext } from './hooks/notification-service-context'
export { notificationKeys, useNotificationsEnabled } from './hooks/use-notifications'
export { PushServiceContext } from './hooks/push-service-context'
export type { NotificationService, PushService } from './services'
export type { Notification, NotificationKind, NotificationPreferences } from './types'
