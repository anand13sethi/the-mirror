/**
 * One error type for everything the UI shows. Services translate whatever the backend or the
 * network throws into an `AppError`; components only ever see its `code` and its user-safe
 * `message`. Raw server messages are kept in `cause` for debugging and never shown.
 *
 * This module is generic on purpose: it must not import supabase-js. Supabase and PostgREST
 * errors are recognised structurally (see `fromSupabaseError`).
 */

export type AppErrorCode =
  | 'auth'
  | 'network'
  | 'not_found'
  | 'forbidden'
  | 'validation'
  | 'rate_limited'
  | 'unconfigured'
  | 'unknown'

/** Neutral, user-safe copy for each code. */
const DEFAULT_MESSAGES: Record<AppErrorCode, string> = {
  auth: 'You need to sign in to do that.',
  network: "We couldn't reach the server. Check your connection and try again.",
  not_found: "We couldn't find that.",
  forbidden: "You don't have access to that.",
  validation: "Something in that doesn't look right. Check it and try again.",
  rate_limited: 'Slow down a little. Try again in a minute.',
  unconfigured: "The backend isn't set up yet.",
  unknown: 'Something went wrong. Please try again.',
}

type AppErrorOptions = {
  /** User-safe text. Defaults to the generic message for the code. */
  message?: string
  /** The original error, for logs and debugging. Never shown to users. */
  cause?: unknown
  /** HTTP status, when the error came from an HTTP response. */
  status?: number
}

export class AppError extends Error {
  readonly code: AppErrorCode
  readonly status: number | undefined

  constructor(code: AppErrorCode, { message, cause, status }: AppErrorOptions = {}) {
    super(message ?? DEFAULT_MESSAGES[code], { cause })
    this.name = 'AppError'
    this.code = code
    this.status = status
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError
}

/** The shape shared by supabase-js `AuthError`, `PostgrestError` and plain `Error`s. */
export type ErrorLike = {
  message?: unknown
  code?: unknown
  status?: unknown
  name?: unknown
}

// PostgREST / Postgres codes.
const POSTGREST_CODES: Record<string, AppErrorCode> = {
  PGRST116: 'not_found', // .single() matched zero (or several) rows
  PGRST301: 'auth', // JWT expired / invalid
  PGRST302: 'auth', // anonymous access is disabled
  '42501': 'forbidden', // insufficient privilege, including row level security violations
  '23505': 'validation', // unique violation
  '23503': 'validation', // foreign key violation
  '23502': 'validation', // not-null violation
  '23514': 'validation', // check violation
  '22P02': 'validation', // invalid text representation
  RL429: 'rate_limited', // too many posts and comments in 10 minutes (the abuse limits migration)
  RL430: 'rate_limited', // too many photo posts today
}

// What a person is told for the two limits above. The default rate-limit message says "a minute", which
// is wrong for a daily cap.
const CODE_MESSAGES: Record<string, string> = {
  RL429: 'Slow down a little. Too many posts and comments in a row, try again in a few minutes.',
  RL430: "That's plenty of photos for one day. Try again tomorrow.",
}

// supabase-js auth error codes.
const AUTH_CODES: Record<string, AppErrorCode> = {
  invalid_credentials: 'auth',
  email_not_confirmed: 'auth',
  session_not_found: 'auth',
  session_expired: 'auth',
  refresh_token_not_found: 'auth',
  refresh_token_already_used: 'auth',
  bad_jwt: 'auth',
  no_authorization: 'auth',
  user_not_found: 'auth',
  not_admin: 'forbidden',
  insufficient_aal: 'forbidden',
  user_banned: 'forbidden',
  validation_failed: 'validation',
  weak_password: 'validation',
  email_address_invalid: 'validation',
  email_exists: 'validation',
  over_request_rate_limit: 'rate_limited',
  over_email_send_rate_limit: 'rate_limited',
  over_sms_send_rate_limit: 'rate_limited',
  user_already_exists: 'validation',
  same_password: 'validation',
}

const NAME_CODES: Record<string, AppErrorCode> = {
  AuthRetryableFetchError: 'network',
  AuthSessionMissingError: 'auth',
  AuthInvalidCredentialsError: 'auth',
  AuthInvalidTokenResponseError: 'auth',
  AuthWeakPasswordError: 'validation',
  ZodError: 'validation',
}

// What browsers throw when a request never gets an HTTP response.
const NETWORK_MESSAGE =
  /failed to fetch|networkerror|network request failed|load failed|fetch failed/i

function lookup(table: Record<string, AppErrorCode>, key: unknown): AppErrorCode | undefined {
  return typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : undefined
}

function codeFromStatus(status: number): AppErrorCode | undefined {
  if (status === 401) return 'auth'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 429) return 'rate_limited'
  if (status === 400 || status === 409 || status === 422) return 'validation'
  return undefined
}

/**
 * Maps a supabase-js / PostgREST error (or any error-shaped object) to an `AppError`.
 * Precedence: network failure, then the error's own code, then its class name, then HTTP status.
 * The user-facing message always comes from our own copy, never from the server's text.
 */
export function fromSupabaseError(error: ErrorLike): AppError {
  const status = typeof error.status === 'number' ? error.status : undefined
  const message = typeof error.message === 'string' ? error.message : ''

  const isNetwork =
    status === 0 || error.name === 'AuthRetryableFetchError' || NETWORK_MESSAGE.test(message)
  const code: AppErrorCode =
    (isNetwork ? 'network' : undefined) ??
    lookup(POSTGREST_CODES, error.code) ??
    lookup(AUTH_CODES, error.code) ??
    lookup(NAME_CODES, error.name) ??
    (status === undefined ? undefined : codeFromStatus(status)) ??
    'unknown'

  const specific = typeof error.code === 'string' && Object.hasOwn(CODE_MESSAGES, error.code)
  return new AppError(code, {
    cause: error,
    status,
    ...(specific ? { message: CODE_MESSAGES[error.code as string] } : {}),
  })
}

/** Turns anything that was thrown into an `AppError`. Safe to call on every caught value. */
export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error
  if (typeof error === 'object' && error !== null) return fromSupabaseError(error)
  return new AppError('unknown', { cause: error })
}
