import { createContext, useContext } from 'react'
import { notificationService, type NotificationService } from '../services'

/** Lets tests swap the service. Without a provider, the real service is used. */
export const NotificationServiceContext = createContext<NotificationService>(notificationService)

export function useNotificationService(): NotificationService {
  return useContext(NotificationServiceContext)
}
