// What the send-push function accepts: a body that lists notification ids. The database sends
// `{ "notification_ids": [...] }`, one request per event. The older `{ "notification_id": "..." }`, from
// before the batching migration, is still accepted so a deploy can happen in either order.

/** The most ids one request may carry. The database sends at most this many. */
export const MAX_IDS = 100

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The distinct ids in a request body. Throws when the body names none, or one that is not a UUID. */
export function idsFrom(body: unknown): string[] {
  const fields = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {}
  const ids = Array.isArray(fields.notification_ids)
    ? (fields.notification_ids as unknown[])
    : [fields.notification_id]
  if (
    ids.length === 0 ||
    !ids.every((id): id is string => typeof id === 'string' && UUID.test(id))
  ) {
    throw new Error('bad ids')
  }
  return [...new Set(ids)]
}
