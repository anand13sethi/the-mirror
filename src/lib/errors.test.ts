import { describe, expect, it } from 'vitest'
import { AppError, fromSupabaseError, isAppError, toAppError } from '@/lib/errors'

describe('AppError', () => {
  it('carries a code, a user-safe default message, status and cause', () => {
    const cause = new Error('raw')
    const error = new AppError('forbidden', { status: 403, cause })
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('AppError')
    expect(error.code).toBe('forbidden')
    expect(error.status).toBe(403)
    expect(error.cause).toBe(cause)
    expect(error.message).toBe("You don't have access to that.")
  })

  it('allows a custom user-safe message', () => {
    expect(new AppError('validation', { message: 'Pick a name.' }).message).toBe('Pick a name.')
  })

  it('is recognised by isAppError only', () => {
    expect(isAppError(new AppError('unknown'))).toBe(true)
    expect(isAppError(new Error('x'))).toBe(false)
    expect(isAppError({ code: 'auth' })).toBe(false)
    expect(isAppError(null)).toBe(false)
  })
})

describe('fromSupabaseError', () => {
  it.each([
    [
      'PostgREST: zero rows from .single()',
      { code: 'PGRST116', message: 'x', status: 406 },
      'not_found',
    ],
    ['PostgREST: expired JWT', { code: 'PGRST301', message: 'JWT expired' }, 'auth'],
    [
      'Postgres: RLS violation',
      { code: '42501', message: 'new row violates row-level security' },
      'forbidden',
    ],
    ['Postgres: unique violation', { code: '23505', message: 'duplicate key' }, 'validation'],
    [
      'auth: invalid credentials',
      { code: 'invalid_credentials', status: 400, name: 'AuthApiError' },
      'auth',
    ],
    ['auth: weak password', { code: 'weak_password', status: 422 }, 'validation'],
    ['auth: banned user', { code: 'user_banned', status: 403 }, 'forbidden'],
    [
      'auth: missing session by class name',
      { name: 'AuthSessionMissingError', message: 'x' },
      'auth',
    ],
    ['HTTP 401', { status: 401, message: 'x' }, 'auth'],
    ['HTTP 403', { status: 403, message: 'x' }, 'forbidden'],
    ['HTTP 404', { status: 404, message: 'x' }, 'not_found'],
    ['HTTP 422', { status: 422, message: 'x' }, 'validation'],
    ['HTTP 500', { status: 500, message: 'boom' }, 'unknown'],
    ['HTTP 429', { status: 429, message: 'slow down' }, 'rate_limited'],
    ['auth: email rate limit', { code: 'over_email_send_rate_limit', status: 429 }, 'rate_limited'],
    ['fetch failure (browser)', { message: 'TypeError: Failed to fetch', code: '' }, 'network'],
    ['fetch failure (Safari)', { message: 'Load failed' }, 'network'],
    [
      'retryable auth fetch error',
      { name: 'AuthRetryableFetchError', status: 0, message: 'x' },
      'network',
    ],
    ['status 0', { status: 0, message: 'x' }, 'network'],
    ['unknown code and no status', { code: 'XX000', message: 'x' }, 'unknown'],
    ['empty object', {}, 'unknown'],
  ] as const)('%s -> %s', (_label, input, code) => {
    expect(fromSupabaseError(input).code).toBe(code)
  })

  it('prefers the error code over the status', () => {
    expect(fromSupabaseError({ code: 'PGRST116', status: 406 }).code).toBe('not_found')
  })

  it('keeps the status and the original error as the cause', () => {
    const original = { code: 'PGRST116', status: 406, message: 'The result contains 0 rows' }
    const error = fromSupabaseError(original)
    expect(error.status).toBe(406)
    expect(error.cause).toBe(original)
  })

  it('never uses the server message as the user-facing message', () => {
    const secretish = 'relation "public.members" does not exist (host db.internal:5432)'
    for (const input of [{ message: secretish }, { message: secretish, status: 500 }]) {
      const error = fromSupabaseError(input)
      expect(error.message).not.toContain('members')
      expect(error.message).not.toContain('db.internal')
    }
  })
})

describe('toAppError', () => {
  it('returns an AppError unchanged', () => {
    const error = new AppError('auth')
    expect(toAppError(error)).toBe(error)
  })

  it('classifies error-shaped objects and plain Errors', () => {
    expect(toAppError({ code: 'PGRST116' }).code).toBe('not_found')
    expect(toAppError(new TypeError('Failed to fetch')).code).toBe('network')
    expect(toAppError(new Error('boom')).code).toBe('unknown')
  })

  it('maps zod-style validation errors by name', () => {
    const zodLike = Object.assign(new Error('bad'), { name: 'ZodError' })
    expect(toAppError(zodLike).code).toBe('validation')
  })

  it('wraps non-objects as unknown, keeping the value as the cause', () => {
    for (const value of ['oops', 42, null, undefined]) {
      const error = toAppError(value)
      expect(error.code).toBe('unknown')
      expect(error.cause).toBe(value)
    }
  })
})
