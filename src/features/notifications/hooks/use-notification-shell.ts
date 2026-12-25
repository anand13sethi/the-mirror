import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { safeNext } from '@/lib/safe-next'

/** The message the service worker sends an open app when a phone notification is tapped. */
export const NAVIGATE_MESSAGE = 'mirror:navigate'

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

/**
 * Shows the unread count on the app icon where the browser supports it (an installed app on iPhone and
 * Android, a desktop PWA), and clears it when there is nothing unread or the member leaves. Failures are
 * ignored: the badge is a convenience.
 */
export function useAppBadge(enabled: boolean, count: number) {
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined') return
    const nav = navigator as BadgeNavigator
    const ignore = () => undefined
    if (count > 0) nav.setAppBadge?.(count).catch(ignore)
    else nav.clearAppBadge?.().catch(ignore)
    return () => {
      nav.clearAppBadge?.().catch(ignore)
    }
  }, [enabled, count])
}

/**
 * When a phone notification is tapped while the app is open, the service worker (public/push-sw.js)
 * focuses the window and sends the page to open. The app goes there with its router, without a reload,
 * so a half-written comment or check-in survives. The path is checked like any `next` link.
 */
export function useNotificationNavigation(enabled: boolean) {
  const navigate = useNavigate()
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
    const container = navigator.serviceWorker
    const onMessage = (event: MessageEvent<unknown>) => {
      const data = event.data
      if (typeof data !== 'object' || data === null) return
      const { type, url } = data as { type?: unknown; url?: unknown }
      if (type !== NAVIGATE_MESSAGE || typeof url !== 'string') return
      void navigate(safeNext(url))
    }
    container.addEventListener('message', onMessage)
    return () => container.removeEventListener('message', onMessage)
  }, [enabled, navigate])
}
