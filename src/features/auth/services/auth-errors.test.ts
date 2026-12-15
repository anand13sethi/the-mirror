import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthWeakPasswordError,
} from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import {
  isAlreadyRegistered,
  INVALID_CREDENTIALS_MESSAGE,
  RESET_LINK_EXPIRED_MESSAGE,
  WEAK_PASSWORD_MESSAGE,
  toPasswordUpdateError,
  toSignInError,
  toSignUpError,
} from './auth-errors'

const api = (message: string, status: number, code?: string) =>
  new AuthApiError(message, status, code)

describe('toPasswordUpdateError', () => {
  it('says the reset link has expired when the session is gone', () => {
    const result = toPasswordUpdateError(new AuthSessionMissingError())
    expect(result.code).toBe('auth')
    expect(result.message).toBe(RESET_LINK_EXPIRED_MESSAGE)
    expect(toPasswordUpdateError(api('Session expired', 401, 'session_not_found')).message).toBe(
      RESET_LINK_EXPIRED_MESSAGE,
    )
  })

  it('maps weak passwords to the shared copy', () => {
    const result = toPasswordUpdateError(new AuthWeakPasswordError('too short', 422, []))
    expect(result.code).toBe('validation')
    expect(result.message).toBe(WEAK_PASSWORD_MESSAGE)
    expect(toPasswordUpdateError(api('weak', 422, 'weak_password')).message).toBe(
      WEAK_PASSWORD_MESSAGE,
    )
  })

  it('tells someone reusing their current password to pick another', () => {
    const result = toPasswordUpdateError(api('same', 422, 'same_password'))
    expect(result.code).toBe('validation')
    expect(result.message).toMatch(/same as your current password/)
  })

  it('passes network and rate-limit failures through', () => {
    expect(toPasswordUpdateError(new AuthRetryableFetchError('Failed to fetch', 0)).code).toBe(
      'network',
    )
    expect(toPasswordUpdateError(api('slow', 429, 'over_request_rate_limit')).code).toBe(
      'rate_limited',
    )
  })

  it('uses our own neutral copy for a refused update, never server text', () => {
    const result = toPasswordUpdateError(
      api('needs a fresh login for secret.person@example.test', 403, 'insufficient_aal'),
    )
    expect(result.code).toBe('unknown')
    expect(result.message).toMatch(/couldn't update your password/)
    expect(result.message).not.toContain('secret.person')
  })

  it('uses the generic message for an unclassified server fault', () => {
    const result = toPasswordUpdateError(api('internal db error for secret.person', 500))
    expect(result.message).toBe('Something went wrong. Please try again.')
    expect(result.message).not.toContain('secret.person')
  })
})

describe('toSignInError', () => {
  // Whatever the server says about *why* sign-in failed, the user sees one sentence.
  it.each([
    ['wrong password', api('Invalid login credentials', 400, 'invalid_credentials')],
    ['unknown email', api('User not found', 400, 'user_not_found')],
    ['banned account', api('User is banned', 403, 'user_banned')],
    ['a 422', api('Something odd', 422)],
    ['a 401', api('Unauthorized', 401)],
    ['a 400 without a code', api('Bad request', 400)],
  ])('uses the generic message for %s', (_label, error) => {
    const result = toSignInError(error)
    expect(result.message).toBe(INVALID_CREDENTIALS_MESSAGE)
    expect(result.code).toBe('auth')
  })

  it('never includes server text', () => {
    const result = toSignInError(api('No user found for secret.person@example.test', 400))
    expect(result.message).not.toContain('secret.person')
  })

  it('reports an unconfirmed email separately', () => {
    const result = toSignInError(api('Email not confirmed', 400, 'email_not_confirmed'))
    expect(result.message).toMatch(/isn't confirmed/)
  })

  it('maps rate limiting to a slow-down message', () => {
    const result = toSignInError(api('Too many requests', 429, 'over_request_rate_limit'))
    expect(result.code).toBe('rate_limited')
    expect(result.message).toMatch(/slow down/i)
  })

  it('maps a network failure to a network message', () => {
    const result = toSignInError(new AuthRetryableFetchError('Failed to fetch', 0))
    expect(result.code).toBe('network')
    expect(result.message).toMatch(/reach the server/)
  })

  it('maps a thrown fetch TypeError to a network message', () => {
    expect(toSignInError(new TypeError('Failed to fetch')).code).toBe('network')
  })
})

describe('toSignUpError', () => {
  it('maps weak passwords to our own copy', () => {
    const fromCode = toSignUpError(
      api('Password should be at least 6 characters', 422, 'weak_password'),
    )
    const fromClass = toSignUpError(new AuthWeakPasswordError('weak', 422, ['length']))
    const leaked = toSignUpError(new AuthWeakPasswordError('pwned', 422, ['pwned']))
    for (const result of [fromCode, fromClass, leaked]) {
      expect(result.code).toBe('validation')
      expect(result.message).toBe(WEAK_PASSWORD_MESSAGE)
      expect(result.message).not.toMatch(/8 characters|at least/)
    }
  })

  it('maps an invalid address', () => {
    expect(toSignUpError(api('x', 400, 'email_address_invalid')).message).toMatch(
      /email address doesn't look right/,
    )
  })

  it('passes rate limits and network failures through', () => {
    expect(toSignUpError(api('x', 429, 'over_email_send_rate_limit')).code).toBe('rate_limited')
    expect(toSignUpError(new AuthRetryableFetchError('x', 0)).code).toBe('network')
  })

  it('uses neutral copy for anything else, never server text', () => {
    const result = toSignUpError(
      api('Signups not allowed for this instance', 422, 'signup_disabled'),
    )
    expect(result.message).toMatch(/couldn't create that account/)
    expect(result.message).not.toMatch(/instance/)
  })
})

describe('isAlreadyRegistered', () => {
  it('recognises the duplicate-account codes only', () => {
    expect(isAlreadyRegistered(api('x', 422, 'user_already_exists'))).toBe(true)
    expect(isAlreadyRegistered(api('x', 422, 'email_exists'))).toBe(true)
    expect(isAlreadyRegistered(api('x', 422, 'weak_password'))).toBe(false)
    expect(isAlreadyRegistered(new Error('nope'))).toBe(false)
    expect(isAlreadyRegistered(null)).toBe(false)
  })
})
