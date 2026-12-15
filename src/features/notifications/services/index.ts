import { isSupabaseConfigured } from '@/config/env'
import type { NotificationService } from './notification-service'
import type { PushService } from './push-service'
import { browserPushService } from './browser-push-service'
import { supabaseNotificationService } from './supabase-notification-service'
import { unconfiguredNotificationService } from './unconfigured-notification-service'
import { AppError } from '@/lib/errors'

export type { NotificationService } from './notification-service'
export type { PushService } from './push-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const notificationService: NotificationService = isSupabaseConfigured
  ? supabaseNotificationService
  : unconfiguredNotificationService

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Phone notifications: real when Supabase is configured, inert otherwise. */
export const pushService: PushService = isSupabaseConfigured
  ? browserPushService
  : { currentEndpoint: unconfigured, enable: unconfigured, disable: unconfigured }
