import { pushService } from '../services'
import type { PushService } from '../services'

/** Signing out never waits longer than this for the browser or the database. */
const TIMEOUT_MS = 3000

/**
 * Called just before signing out: removes this device's push subscription (the database row first,
 * then the browser's own subscription), so the next notification for this person does not reach a
 * phone someone else may now hold. It is a courtesy and never stops the sign-out: any failure, or no
 * answer within a few seconds, is ignored. A device that could not be removed is moved to whoever signs
 * in on it next (save_push_subscription), and a push service that reports it gone is cleaned up by
 * send-push.
 */
export async function forgetThisDevice(service: PushService = pushService): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    // Without a registered service worker there is no subscription, and `ready` would never answer.
    if (!(await navigator.serviceWorker.getRegistration())) return
    await Promise.race([
      service.disable(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, TIMEOUT_MS)
      }),
    ])
  } catch {
    // Ignored on purpose: signing out matters more than tidying up.
  } finally {
    clearTimeout(timer)
  }
}
