import { parseVapidPublicKey } from './env-validation'

/**
 * The public Web Push (VAPID) key from the build, or undefined when phone notifications are not
 * configured. Public by design: it is in the bundle, and only the server's private key can sign.
 */
export const VAPID_PUBLIC_KEY: string | undefined = parseVapidPublicKey(
  import.meta.env.VITE_VAPID_PUBLIC_KEY,
)
