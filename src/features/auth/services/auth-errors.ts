import { AppError, toAppError, type ErrorLike } from '@/lib/errors'

// Generic on purpose: the same text whether the email exists, the password is wrong, or the
// account is banned, so the sign-in form can't be used to find out who has an account.
export const INVALID_CREDENTIALS_MESSAGE = "That email and password combination didn't work."
const EMAIL_NOT_CONFIRMED_MESSAGE =
  "Your email isn't confirmed yet. Check your inbox for the confirmation link."
// Covers every reason Supabase can reject a password (too short, too common, found in a breach).
export const WEAK_PASSWORD_MESSAGE =
  "That password isn't acceptable. Pick a longer, less common one."
const SIGN_UP_FAILED_MESSAGE = "We couldn't create that account. Try again in a moment."
const INVALID_EMAIL_MESSAGE = "That email address doesn't look right."
export const RESET_LINK_EXPIRED_MESSAGE = 'That reset link has expired. Request a new one.'
const SAME_PASSWORD_MESSAGE = "That's the same as your current password. Pick a different one."
const UPDATE_PASSWORD_FAILED_MESSAGE = "We couldn't update your password. Try again in a moment."

function codeOf(error: unknown): string | undefined {
  const code = typeof error === 'object' && error !== null ? (error as ErrorLike).code : undefined
  return typeof code === 'string' ? code : undefined
}

// Failures that mean the same thing in every flow and already have good generic copy.
function passThrough(error: AppError): boolean {
  return (
    error.code === 'network' ||
    error.code === 'rate_limited' ||
    error.code === 'unconfigured' ||
    error.code === 'unknown'
  )
}

/** Sign-in failures: credential problems collapse into one message that reveals nothing. */
export function toSignInError(error: unknown): AppError {
  const base = toAppError(error)
  if (passThrough(base)) return base
  // Only reported by Supabase after the password checked out, so it reveals nothing new.
  if (codeOf(error) === 'email_not_confirmed') {
    return new AppError('auth', { message: EMAIL_NOT_CONFIRMED_MESSAGE, cause: error })
  }
  return new AppError('auth', {
    message: INVALID_CREDENTIALS_MESSAGE,
    cause: error,
    status: base.status,
  })
}

/** Sign-up failures. (An already-registered address is NOT an error: see `isAlreadyRegistered`.) */
export function toSignUpError(error: unknown): AppError {
  const base = toAppError(error)
  if (passThrough(base)) return base
  const code = codeOf(error)
  if (code === 'weak_password' || (error as ErrorLike | null)?.name === 'AuthWeakPasswordError') {
    return new AppError('validation', { message: WEAK_PASSWORD_MESSAGE, cause: error })
  }
  if (code === 'email_address_invalid') {
    return new AppError('validation', { message: INVALID_EMAIL_MESSAGE, cause: error })
  }
  // Anything else (sign-ups switched off, a server fault) gets neutral copy of our own.
  return new AppError('unknown', {
    message: SIGN_UP_FAILED_MESSAGE,
    cause: error,
    status: base.status,
  })
}

/**
 * Setting a new password (the reset page). An auth failure means the session that the reset link
 * created is no longer valid, so the only useful next step is asking for a new link.
 */
export function toPasswordUpdateError(error: unknown): AppError {
  const base = toAppError(error)
  if (passThrough(base)) return base
  if (base.code === 'auth') {
    return new AppError('auth', { message: RESET_LINK_EXPIRED_MESSAGE, cause: error })
  }
  const code = codeOf(error)
  if (code === 'weak_password' || (error as ErrorLike | null)?.name === 'AuthWeakPasswordError') {
    return new AppError('validation', { message: WEAK_PASSWORD_MESSAGE, cause: error })
  }
  if (code === 'same_password') {
    return new AppError('validation', { message: SAME_PASSWORD_MESSAGE, cause: error })
  }
  return new AppError('unknown', {
    message: UPDATE_PASSWORD_FAILED_MESSAGE,
    cause: error,
    status: base.status,
  })
}

/**
 * With email confirmation on, Supabase hides duplicate sign-ups itself. With it off it returns
 * an error instead; we treat that like success so the outcome never depends on the account.
 */
export function isAlreadyRegistered(error: unknown): boolean {
  const code = codeOf(error)
  return code === 'user_already_exists' || code === 'email_exists'
}
