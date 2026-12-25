import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import { PUSH_COPY } from '../copy'
import type { PushService } from './push-service'

/** The browser and database calls the service makes. Injected so the tests can fake each one. */
export type PushDeps = {
  /** The active service worker registration (waits until one is ready). */
  registration(): Promise<ServiceWorkerRegistration>
  requestPermission(): Promise<NotificationPermission>
  saveSubscription(args: { p_endpoint: string; p_p256dh: string; p_auth: string }): PromiseLike<{
    error: unknown
  }>
  removeSubscription(args: { p_endpoint: string }): PromiseLike<{ error: unknown }>
}

const BLOCKED_MESSAGE =
  'Notifications are blocked for The Mirror. Allow them in your browser or phone settings, then try again.'

/** A VAPID public key (base64url) as the bytes the browser expects for `applicationServerKey`. */
export function applicationServerKeyBytes(vapidPublicKey: string): Uint8Array<ArrayBuffer> {
  const base64 = vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/**
 * The push service over the browser's Push API and the two database functions. Order matters:
 * enabling saves the subscription first and unsubscribes the browser if saving fails, so a browser is
 * never subscribed without the database knowing; disabling removes the database row first, so a
 * failed removal leaves the browser subscribed, which is what the screen still shows.
 */
export function createBrowserPushService(deps: PushDeps): PushService {
  return {
    async currentEndpoint() {
      const registration = await deps.registration()
      const subscription = await registration.pushManager.getSubscription()
      if (!subscription) return null
      const json = subscription.toJSON()
      const p256dh = json.keys?.p256dh
      const auth = json.keys?.auth
      if (!json.endpoint || !p256dh || !auth) {
        await subscription.unsubscribe()
        return null
      }
      // A browser can still be subscribed from an earlier sign-in. Saving again is idempotent and moves
      // the row to the person now signed in, so the notifications follow them, not the last person.
      const { error } = await deps.saveSubscription({
        p_endpoint: json.endpoint,
        p_p256dh: p256dh,
        p_auth: auth,
      })
      if (error) throw toAppError(error)
      return json.endpoint
    },

    async enable(vapidPublicKey) {
      const permission = await deps.requestPermission()
      if (permission !== 'granted') throw new AppError('validation', { message: BLOCKED_MESSAGE })

      const registration = await deps.registration()
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKeyBytes(vapidPublicKey),
      })
      const json = subscription.toJSON()
      const endpoint = json.endpoint
      const p256dh = json.keys?.p256dh
      const auth = json.keys?.auth
      if (!endpoint || !p256dh || !auth) {
        await subscription.unsubscribe()
        throw new AppError('unknown', {
          message: "This browser didn't give a complete subscription. Try again.",
        })
      }

      const { error } = await deps.saveSubscription({
        p_endpoint: endpoint,
        p_p256dh: p256dh,
        p_auth: auth,
      })
      if (error) {
        await subscription.unsubscribe()
        throw toAppError(error)
      }

      // Proof that it works, through the same service worker that will show the real ones. Nothing
      // depends on it: a browser that refuses to show it has still been subscribed.
      try {
        await registration.showNotification(PUSH_COPY.title, {
          body: PUSH_COPY.enabled,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'push-enabled',
        })
      } catch {
        // Ignored on purpose.
      }
    },

    async disable() {
      const registration = await deps.registration()
      const subscription = await registration.pushManager.getSubscription()
      if (!subscription) return

      const { error } = await deps.removeSubscription({ p_endpoint: subscription.endpoint })
      if (error) throw toAppError(error)
      await subscription.unsubscribe()
    },
  }
}

/** The app's push service, wired to the real browser and Supabase. Nothing runs until it is called. */
export const browserPushService: PushService = createBrowserPushService({
  registration: () => navigator.serviceWorker.ready,
  requestPermission: () => Notification.requestPermission(),
  saveSubscription: (args) => getSupabase().rpc('save_push_subscription', args),
  removeSubscription: (args) => getSupabase().rpc('remove_push_subscription', args),
})
