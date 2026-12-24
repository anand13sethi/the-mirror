import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { AppError } from '@/lib/errors'
import type { NotificationPreferences } from '../types'
import { useNotificationService } from './notification-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const notificationKeys = {
  all: (userId: string | null) => ['notifications', userId] as const,
  list: (userId: string | null) => [...notificationKeys.all(userId), 'list'] as const,
  unread: (userId: string | null) => [...notificationKeys.all(userId), 'unread'] as const,
  preferences: (userId: string | null) => [...notificationKeys.all(userId), 'preferences'] as const,
}

/**
 * Whether notifications run for the signed-in person: Supabase is configured, someone is signed in,
 * and they are a member. The Ghost is not a member, so the Ghost gets no notifications and no calls.
 */
export function useNotificationsEnabled(): { userId: string | null; enabled: boolean } {
  const { user, status, isConfigured } = useAuth()
  const access = useAccess()
  const userId = user?.id ?? null
  return {
    userId,
    enabled:
      isConfigured &&
      status === 'authenticated' &&
      userId !== null &&
      access.data?.isMember === true,
  }
}

/** The newest notifications. Read only while the panel is open. Refetched when the window regains focus. */
export function useNotificationList(open: boolean) {
  const { userId, enabled } = useNotificationsEnabled()
  const service = useNotificationService()
  return useQuery({
    queryKey: notificationKeys.list(userId),
    queryFn: () => service.listNotifications(),
    enabled: enabled && open,
    refetchOnWindowFocus: true,
  })
}

/** The unread count for the bell badge. Refetched when the window regains focus. */
export function useUnreadCount() {
  const { userId, enabled } = useNotificationsEnabled()
  const service = useNotificationService()
  return useQuery({
    queryKey: notificationKeys.unread(userId),
    queryFn: () => service.countUnread(),
    enabled,
    refetchOnWindowFocus: true,
  })
}

/** Marks everything read, then reads the list and the count again. */
export function useMarkAllRead() {
  const { userId } = useNotificationsEnabled()
  const service = useNotificationService()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (userId === null) throw new AppError('auth')
      await service.markAllRead()
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(userId) }),
  })
}

/** Marks these notifications read (the row that was tapped), then reads the list and the count again. */
export function useMarkRead() {
  const { userId } = useNotificationsEnabled()
  const service = useNotificationService()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (userId === null) throw new AppError('auth')
      await service.markRead(ids)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(userId) }),
  })
}

/** The caller's two preferences. Nothing runs until the member is known. */
export function useNotificationPreferences() {
  const { userId, enabled } = useNotificationsEnabled()
  const service = useNotificationService()
  return useQuery({
    queryKey: notificationKeys.preferences(userId),
    queryFn: () => {
      if (userId === null) throw new AppError('auth')
      return service.getPreferences(userId)
    },
    enabled,
  })
}

/** Saves both preferences at once. On success the new values replace the cached ones. */
export function useSaveNotificationPreferences() {
  const { userId } = useNotificationsEnabled()
  const service = useNotificationService()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (preferences: NotificationPreferences) => {
      if (userId === null) throw new AppError('auth')
      await service.savePreferences(userId, preferences)
      return preferences
    },
    onSuccess: (preferences) => {
      queryClient.setQueryData(notificationKeys.preferences(userId), preferences)
    },
  })
}
