import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNotificationsEnabled } from './use-notifications'
import { usePushService } from './push-service-context'

/** Query keys for this browser's push subscription, scoped by user id like the other notification keys. */
export const pushKeys = {
  endpoint: (userId: string | null) => ['notifications', userId, 'push', 'endpoint'] as const,
}

/**
 * This browser's push endpoint, or null when this browser is not subscribed for the caller. Pass
 * `active: false` when the section is not shown, so nothing is read from the browser.
 */
export function usePhoneNotifications({ active = true }: { active?: boolean } = {}) {
  const { userId, enabled } = useNotificationsEnabled()
  const service = usePushService()
  return useQuery({
    queryKey: pushKeys.endpoint(userId),
    queryFn: () => service.currentEndpoint(),
    enabled: active && enabled && userId !== null,
  })
}

/** Turns phone notifications on for this browser. Asks for permission first, so call it from a click. */
export function useEnablePhoneNotifications() {
  const { userId } = useNotificationsEnabled()
  const service = usePushService()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (vapidPublicKey: string) => service.enable(vapidPublicKey),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushKeys.endpoint(userId) }),
  })
}

/** Turns phone notifications off for this browser. */
export function useDisablePhoneNotifications() {
  const { userId } = useNotificationsEnabled()
  const service = usePushService()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => service.disable(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: pushKeys.endpoint(userId) }),
  })
}
