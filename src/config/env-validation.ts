/**
 * Pure validation of the public build-time configuration. No dependencies and no access to
 * `import.meta.env`, because two very different callers share it:
 *
 * - the app (`./env.ts`), which validates the values baked into the bundle, and
 * - `vite.config.ts`, which runs in Node and must FAIL THE BUILD when a secret was pasted into a
 *   `VITE_*` variable (for example in Cloudflare Workers Builds, which only runs `npm run build`).
 *
 * Every `VITE_*` value is inlined into the JavaScript bundle and readable by anyone who opens the
 * site, so only public values belong here. The Supabase publishable key is public by design: row
 * level security, not secrecy of the key, is what protects the data.
 *
 * The publishable key must start with `sb_publishable_`. The legacy anon JWT is deliberately NOT
 * accepted: Supabase plans to retire it, it cannot be told apart from a service_role JWT by prefix
 * (only by decoding it), and one accepted format means one rule to check and document.
 *
 * Missing configuration never throws; it yields `{ configured: false }` so the app can render a
 * helpful screen. Results and messages only ever name variables, never echo their values.
 */

export const ENV_VARS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'] as const
export type EnvVarName = (typeof ENV_VARS)[number]

export const PUBLISHABLE_KEY_PREFIX = 'sb_publishable_'

/**
 * The public half of the Web Push (VAPID) key pair: an uncompressed P-256 point, base64url. It is 65
 * bytes, so 87 characters, and always starts with "B". It is optional. Its private half is a secret and
 * must never be in a VITE_* variable; a value that does not have this shape is refused at build time.
 */
export const VAPID_PUBLIC_KEY_VARIABLE = 'VITE_VAPID_PUBLIC_KEY'
export const VAPID_PUBLIC_KEY_PATTERN = /^B[A-Za-z0-9_-]{86}$/
const SECRET_KEY_PREFIX = 'sb_secret_'
const PUBLISHABLE_KEY_PATTERN = new RegExp(`^${PUBLISHABLE_KEY_PREFIX}[A-Za-z0-9_-]+$`)
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export type EnvResult =
  | {
      configured: true
      supabaseUrl: string
      supabasePublishableKey: string
    }
  | {
      configured: false
      /**
       * `missing`: nothing usable was provided. `invalid`: a value is present but malformed.
       * `secret`: a value looks like a secret (service_role) key; refused outright.
       */
      reason: 'missing' | 'invalid' | 'secret'
      /** The variables that caused the problem (names only, never values). */
      variables: readonly EnvVarName[]
    }

/** Decodes a JWT payload without verifying it. Returns undefined for anything that isn't a JWT. */
function decodeJwtPayload(token: string): Record<string, unknown> | undefined {
  const parts = token.split('.')
  if (parts.length !== 3 || !parts[1]) return undefined
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const payload: unknown = JSON.parse(atob(padded))
    return typeof payload === 'object' && payload !== null && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

/** True for `sb_secret_...` keys and for JWTs whose role is `service_role`. */
export function looksLikeSecret(value: string): boolean {
  if (value.startsWith(SECRET_KEY_PREFIX)) return true
  return decodeJwtPayload(value)?.role === 'service_role'
}

/** https, or plain http for localhost only; origin only (no credentials, path, query or hash). */
function isValidSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value)
    const allowedProtocol =
      url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))
    return (
      allowedProtocol &&
      url.username === '' &&
      url.password === '' &&
      url.pathname === '/' &&
      url.search === '' &&
      url.hash === ''
    )
  } catch {
    return false
  }
}

/** Empty or whitespace-only values (`VITE_X=` in a .env file) count as not provided. */
function readValue(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return trimmed === '' ? undefined : trimmed
}

/** Pure and side-effect free, so it can be tested with any input. Never throws. */
export function parseEnv(rawEnv: Readonly<Record<string, unknown>>): EnvResult {
  const values: Partial<Record<EnvVarName, string>> = {}
  for (const name of ENV_VARS) {
    const value = readValue(rawEnv[name])
    if (value !== undefined) values[name] = value
  }

  // A secret in either variable is the most urgent problem, so it wins over everything else.
  const secret = ENV_VARS.filter((name) => {
    const value = values[name]
    return value !== undefined && looksLikeSecret(value)
  })
  if (secret.length > 0) return { configured: false, reason: 'secret', variables: secret }

  const { VITE_SUPABASE_URL: supabaseUrl, VITE_SUPABASE_PUBLISHABLE_KEY: supabasePublishableKey } =
    values

  const invalid = ENV_VARS.filter((name) => {
    const value = values[name]
    if (value === undefined) return false
    return name === 'VITE_SUPABASE_URL'
      ? !isValidSupabaseUrl(value)
      : !PUBLISHABLE_KEY_PATTERN.test(value)
  })
  if (invalid.length > 0) return { configured: false, reason: 'invalid', variables: invalid }

  if (supabaseUrl === undefined || supabasePublishableKey === undefined) {
    return {
      configured: false,
      reason: 'missing',
      variables: ENV_VARS.filter((name) => values[name] === undefined),
    }
  }
  return { configured: true, supabaseUrl, supabasePublishableKey }
}

/**
 * The VAPID public key when it has the right shape, otherwise undefined. Never throws.
 */
export function parseVapidPublicKey(raw: unknown): string | undefined {
  const value = readValue(raw)
  return value !== undefined && VAPID_PUBLIC_KEY_PATTERN.test(value) ? value : undefined
}

/**
 * Names of every `VITE_*` variable whose value looks like a secret. Checks all of them, not just
 * the two we read, because anything with that prefix ends up in the public bundle. The VAPID variable
 * must hold exactly the public key shape, so anything else in it (a private key, for example) counts.
 */
export function findSecretVariables(rawEnv: Readonly<Record<string, unknown>>): string[] {
  return Object.keys(rawEnv).filter((name) => {
    if (!name.startsWith('VITE_')) return false
    const value = readValue(rawEnv[name])
    if (value === undefined) return false
    if (name === VAPID_PUBLIC_KEY_VARIABLE) return !VAPID_PUBLIC_KEY_PATTERN.test(value)
    return looksLikeSecret(value)
  })
}

/**
 * Build-time guard (used by vite.config.ts): throws if any `VITE_*` value looks like a secret.
 * The message names the variables and never includes a value.
 */
export function assertNoSecretsInEnv(rawEnv: Readonly<Record<string, unknown>>): void {
  const names = findSecretVariables(rawEnv)
  if (names.length === 0) return
  const secrets = names.filter((name) => name !== VAPID_PUBLIC_KEY_VARIABLE)
  if (secrets.length === 0) {
    throw new Error(
      `Refusing to build or serve: ${VAPID_PUBLIC_KEY_VARIABLE} must hold only the public VAPID key ` +
        '(87 characters, starting with "B", from `npx web-push generate-vapid-keys`). Check it for a ' +
        'stray character, or a private key pasted by mistake. The private key is a secret: it never ' +
        'goes in a VITE_* variable.',
    )
  }
  throw new Error(
    `Refusing to build or serve: ${secrets.join(', ')} looks like a secret key (an sb_secret_ key or a ` +
      'service_role JWT). VITE_* values are baked into the public bundle, so a secret there is ' +
      'exposed to everyone. Remove it (check .env files, your shell, and the Cloudflare build ' +
      'variables), use the publishable key (sb_publishable_...) instead, and rotate the secret ' +
      'key in the Supabase dashboard if it was ever shared or deployed.',
  )
}
