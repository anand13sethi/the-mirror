/**
 * The seam between the UI and this browser's push subscription. Implementations throw `AppError` with
 * user-safe messages. A subscription is saved for the signed-in member only; the database decides who
 * may save or remove it (see docs/features/notifications.md, "Phone notifications").
 */
export type PushService = {
  /** This browser's push endpoint, or null when this browser is not subscribed. */
  currentEndpoint(): Promise<string | null>
  /** Asks for permission, subscribes this browser, and saves the subscription for the caller. */
  enable(vapidPublicKey: string): Promise<void>
  /** Removes this browser's subscription for the caller, then unsubscribes the browser. */
  disable(): Promise<void>
}
