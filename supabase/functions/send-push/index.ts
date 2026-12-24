// Edge Function: delivers one notification to the phones of its recipient. A database trigger calls it
// with the notification id when a notification is written (see the web push migration). It reads the
// notification and the recipient's device subscriptions with the service role, sends one encrypted
// Web Push per device, and removes any device whose push service says it is gone.
//
// Called by the database, not by a user, so it is deployed with --no-verify-jwt and guarded by the
// shared secret PUSH_SECRET in the x-push-secret header. See docs/database.md, "Web push".
//
// Deno runtime: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. VAPID_PUBLIC_KEY,
// VAPID_PRIVATE_KEY and VAPID_SUBJECT are set as secrets (see docs/database.md).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { secretMatches } from '../_shared/secret.ts'
import { isKind, messageFor } from './message.ts'
import { sendWebPush, type PushSubscription, type VapidKeys } from './web-push.ts'

const JSON_HEADERS = { 'Content-Type': 'application/json' }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
}

/** The VAPID keys from the function's secrets. Throws when one is missing or malformed. */
function vapidFromEnv(): VapidKeys {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
  const subject = Deno.env.get('VAPID_SUBJECT') ?? ''
  if (!publicKey || !privateKey || !/^(mailto:|https:\/\/)/.test(subject)) {
    throw new Error('VAPID secrets are not set')
  }
  return { publicKey, privateKey, subject }
}

Deno.serve(async (request: Request) => {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!secretMatches(request.headers.get('x-push-secret'), Deno.env.get('PUSH_SECRET'))) {
    return json({ error: 'unauthorized' }, 401)
  }

  let notificationId: unknown
  try {
    const body: unknown = await request.json()
    notificationId =
      typeof body === 'object' && body !== null
        ? (body as Record<string, unknown>).notification_id
        : undefined
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  if (typeof notificationId !== 'string' || !UUID.test(notificationId)) {
    return json({ error: 'bad_request' }, 400)
  }

  const started = Date.now()
  try {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    )
    const counts = await deliver(admin, notificationId, vapidFromEnv())
    // One line per run, so a delivery can be seen in the function logs. Counts and timing only: no
    // notification, device or endpoint detail.
    console.log('send-push', JSON.stringify({ ...counts, ms: Date.now() - started }))
    return json(counts)
  } catch (error) {
    // The detail stays in the function logs; the caller gets a fixed message.
    console.error('send-push failed', error)
    return json({ error: 'send_failed' }, 500)
  }
})

/** Sends one notification to every device of its recipient. Returns the counts, never a device id. */
async function deliver(admin: SupabaseClient, notificationId: string, vapid: VapidKeys) {
  const { data: notification, error: notificationError } = await admin
    .from('notifications')
    .select('id, recipient_id, kind')
    .eq('id', notificationId)
    .maybeSingle()
  if (notificationError) throw notificationError
  // Deleted (for example by an account deletion) or never written: nothing to send.
  if (!notification || !isKind(notification.kind)) return { sent: 0, removed: 0, failed: 0 }

  const { data: devices, error: devicesError } = await admin
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .eq('user_id', notification.recipient_id)
  if (devicesError) throw devicesError

  // The phone shows only this. The app shows the full notification.
  const message = {
    title: 'The Mirror',
    body: messageFor(notification.kind),
    url: '/home',
    tag: notification.id,
  }
  const counts = { sent: 0, removed: 0, failed: 0 }
  // One device at a time. A failure for one device is counted and never stops the others.
  for (const device of devices ?? []) {
    try {
      const subscription: PushSubscription = {
        endpoint: device.endpoint,
        p256dh: device.p256dh,
        auth: device.auth,
      }
      const response = await sendWebPush(subscription, message, vapid)
      if (response.ok) {
        counts.sent += 1
      } else if (response.status === 404 || response.status === 410) {
        // The browser unsubscribed or the app was removed: forget the device.
        const { error } = await admin
          .from('push_subscriptions')
          .delete()
          .eq('endpoint', device.endpoint)
        if (error) throw error
        counts.removed += 1
      } else {
        // Status only: the endpoint is a secret-like address and is never logged.
        console.error('push rejected', response.status)
        counts.failed += 1
      }
    } catch (error) {
      // The name only: a network error can carry the endpoint in its message.
      console.error('push failed', error instanceof Error ? error.name : 'unknown')
      counts.failed += 1
    }
  }
  return counts
}
