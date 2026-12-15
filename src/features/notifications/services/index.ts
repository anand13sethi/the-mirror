import { isSupabaseConfigured } from '@/config/env'
import type { NotificationService } from './notification-service'
import { supabaseNotificationService } from './supabase-notification-service'
import { unconfiguredNotificationService } from './unconfigured-notification-service'

export type { NotificationService } from './notification-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const notificationService: NotificationService = isSupabaseConfigured
  ? supabaseNotificationService
  : unconfiguredNotificationService
