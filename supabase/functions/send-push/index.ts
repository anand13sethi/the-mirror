// Edge Function: delivers notifications to the phones of their recipients. A database trigger calls it
// once per event with the ids of the notifications that were written (see the web push migrations; the
// older single `notification_id` body is still accepted while a deploy rolls out). It reads the
// notifications and the recipients' device subscriptions with the service role, sends one encrypted Web
// Push per notification and device, all in parallel, and removes any device whose push service says
// it is gone.
//
// Called by the database, not by a user, so it is deployed with --no-verify-jwt and guarded by the
// shared secret PUSH_SECRET in the x-push-secret header. See docs/database.md, "Web push".
//
// Deno runtime: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. VAPID_PUBLIC_KEY,
// VAPID_PRIVATE_KEY and VAPID_SUBJECT are set as secrets (see docs/database.md).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'
import { secretMatches } from '../_shared/secret.ts'
import { isKind, messageFor, pathFor, tagFor } from './message.ts'
import { idsFrom, MAX_IDS } from './request.ts'
import { sendWebPush, type PushSubscription, type VapidKeys } from './web-push.ts'

const JSON_HEADERS = { 'Content-Type': 'application/json' }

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

  let notificationIds: string[]
  try {
    notificationIds = idsFrom(await request.json())
  } catch {
    return json({ error: 'bad_request' }, 400)
  }
  if (notificationIds.length === 0 || notificationIds.length > MAX_IDS) {
    return json({ error: 'bad_request' }, 400)
  }

  const started = Date.now()
  try {
    const admin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false, autoRefreshToken: false } },
    )
    const counts = await deliver(admin, notificationIds, vapidFromEnv())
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

type Counts = { sent: number; removed: number; failed: number }

/** Sends each notification to every device of its recipient. Returns the counts, never a device id. */
async function deliver(admin: SupabaseClient, notificationIds: string[], vapid: VapidKeys) {
  const counts: Counts = { sent: 0, removed: 0, failed: 0 }
  const { data: notifications, error: notificationError } = await admin
    .from('notifications')
    .select('id, recipient_id, kind, subject_id')
    .in('id', notificationIds)
  if (notificationError) throw notificationError
  // Deleted (for example by an account deletion) or never written: nothing to send for those.
  const known = notifications ?? []
  if (known.length === 0) return counts

  const { data: devices, error: devicesError } = await admin
    .from('push_subscriptions')
    .select('user_id, endpoint, p256dh, auth')
    .in('user_id', [...new Set(known.map((notification) => notification.recipient_id))])
  if (devicesError) throw devicesError

  // Every device of every notification at once. A failure for one is counted and never stops the others.
  const sends: Promise<keyof Counts>[] = []
  for (const notification of known) {
    if (!isKind(notification.kind)) continue
    // The phone shows only this. The app shows the full notification.
    const message = {
      title: 'The Mirror',
      body: messageFor(notification.kind),
      url: pathFor(notification.kind, notification.subject_id),
      tag: tagFor(notification.kind, notification.subject_id),
    }
    for (const device of devices ?? []) {
      if (device.user_id !== notification.recipient_id) continue
      sends.push(sendToDevice(admin, device, message, vapid))
    }
  }
  for (const outcome of await Promise.allSettled(sends)) {
    // sendToDevice never rejects; a rejection here would still count as a failure.
    counts[outcome.status === 'fulfilled' ? outcome.value : 'failed'] += 1
  }
  return counts
}

type Device = { endpoint: string; p256dh: string; auth: string }

/** One notification to one device. Resolves to the counter it belongs to. */
async function sendToDevice(
  admin: SupabaseClient,
  device: Device,
  message: unknown,
  vapid: VapidKeys,
): Promise<keyof Counts> {
  try {
    const subscription: PushSubscription = {
      endpoint: device.endpoint,
      p256dh: device.p256dh,
      auth: device.auth,
    }
    const response = await sendWebPush(subscription, message, vapid)
    if (response.ok) return 'sent'
    if (response.status === 404 || response.status === 410) {
      // The browser unsubscribed or the app was removed: forget the device.
      const { error } = await admin
        .from('push_subscriptions')
        .delete()
        .eq('endpoint', device.endpoint)
      if (error) throw error
      return 'removed'
    }
    // Status only: the endpoint is a secret-like address and is never logged.
    console.error('push rejected', response.status)
    return 'failed'
  } catch (error) {
    // The name only: a network error can carry the endpoint in its message.
    console.error('push failed', error instanceof Error ? error.name : 'unknown')
    return 'failed'
  }
}
