import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js'
import type { User } from '@supabase/supabase-js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { INVALID_CREDENTIALS_MESSAGE } from './auth-errors'
import { supabaseAuthService, toAuthUser } from './supabase-auth-service'

// A structural fake at the `getSupabase` boundary. Only the auth methods the service uses.
type StateCallback = (event: string, session: { user: User } | null) => void
const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
}))
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ auth }) }))

const fakeUser = (overrides: Partial<User> = {}): User =>
  ({
    id: 'user-1',
    email: 'test.user@example.test',
    user_metadata: { display_name: 'Test User' },
    ...overrides,
  }) as User

beforeEach(() => {
  vi.resetAllMocks()
})

describe('toAuthUser', () => {
  it('maps id, email and display name', () => {
    expect(toAuthUser(fakeUser())).toEqual({
      id: 'user-1',
      email: 'test.user@example.test',
      displayName: 'Test User',
    })
  })

  it('trims the display name', () => {
    expect(
      toAuthUser(fakeUser({ user_metadata: { display_name: '  Padded  ' } }))?.displayName,
    ).toBe('Padded')
  })

  it.each([
    ['missing metadata', {}],
    ['an empty name', { display_name: '' }],
    ['a blank name', { display_name: '   ' }],
    ['a non-string name', { display_name: 42 }],
  ])('falls back to "Member", never the email, for %s', (_label, metadata) => {
    expect(toAuthUser(fakeUser({ user_metadata: metadata }))?.displayName).toBe('Member')
  })

  it('falls back to a neutral name when there is no email either', () => {
    expect(toAuthUser(fakeUser({ email: undefined, user_metadata: {} }))?.displayName).toBe(
      'Member',
    )
  })

  it('returns null for no user', () => {
    expect(toAuthUser(null)).toBeNull()
    expect(toAuthUser(undefined)).toBeNull()
  })
})

describe('signIn', () => {
  it('passes the credentials through', async () => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: null })
    await supabaseAuthService.signIn({ email: 'a@b.test', password: 'pw' })
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.test', password: 'pw' })
  })

  it('shows one identical message whatever the reason credentials failed', async () => {
    const reasons = [
      new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
      new AuthApiError('User not found', 400, 'user_not_found'),
      new AuthApiError('User is banned', 400, 'user_banned'),
      new AuthApiError('whatever', 422, undefined),
    ]
    const messages: string[] = []
    for (const error of reasons) {
      auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error })
      await supabaseAuthService
        .signIn({ email: 'a@b.test', password: 'pw' })
        .catch((caught: Error) => messages.push(caught.message))
    }
    expect(messages).toEqual(reasons.map(() => INVALID_CREDENTIALS_MESSAGE))
  })

  it('reports rate limiting', async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: new AuthApiError('slow', 429, 'over_request_rate_limit'),
    })
    await expect(
      supabaseAuthService.signIn({ email: 'a@b.test', password: 'pw' }),
    ).rejects.toMatchObject({ code: 'rate_limited' })
  })

  it('reports network failures, whether returned or thrown', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({
      data: {},
      error: new AuthRetryableFetchError('Failed to fetch', 0),
    })
    await expect(
      supabaseAuthService.signIn({ email: 'a@b.test', password: 'pw' }),
    ).rejects.toMatchObject({ code: 'network' })
    auth.signInWithPassword.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(
      supabaseAuthService.signIn({ email: 'a@b.test', password: 'pw' }),
    ).rejects.toMatchObject({ code: 'network' })
  })
})

describe('signUp', () => {
  const input = { email: 'a@b.test', password: 'pw-long-enough', displayName: 'Test User' }

  it('sends the display name and a /login redirect', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null, user: fakeUser() }, error: null })
    await supabaseAuthService.signUp(input)
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'a@b.test',
      password: 'pw-long-enough',
      options: {
        data: { display_name: 'Test User' },
        emailRedirectTo: `${window.location.origin}/login?verified=1`,
      },
    })
  })

  it('reports confirmation_required when there is no session yet', async () => {
    auth.signUp.mockResolvedValue({ data: { session: null, user: fakeUser() }, error: null })
    await expect(supabaseAuthService.signUp(input)).resolves.toEqual({
      status: 'confirmation_required',
    })
  })

  it('reports signed_in when confirmation is off and a session came back', async () => {
    auth.signUp.mockResolvedValue({
      data: { session: { user: fakeUser() }, user: fakeUser() },
      error: null,
    })
    await expect(supabaseAuthService.signUp(input)).resolves.toEqual({ status: 'signed_in' })
  })

  it('gives an already-registered address the same outcome as a new one', async () => {
    auth.signUp.mockResolvedValue({
      data: { session: null, user: null },
      error: new AuthApiError('User already registered', 422, 'user_already_exists'),
    })
    await expect(supabaseAuthService.signUp(input)).resolves.toEqual({
      status: 'confirmation_required',
    })
  })

  it('maps weak passwords and rate limits', async () => {
    auth.signUp.mockResolvedValueOnce({
      data: {},
      error: new AuthApiError('weak', 422, 'weak_password'),
    })
    await expect(supabaseAuthService.signUp(input)).rejects.toMatchObject({ code: 'validation' })
    auth.signUp.mockResolvedValueOnce({
      data: {},
      error: new AuthApiError('slow', 429, 'over_email_send_rate_limit'),
    })
    await expect(supabaseAuthService.signUp(input)).rejects.toMatchObject({ code: 'rate_limited' })
  })
})

describe('requestPasswordReset', () => {
  it('asks for a reset email that returns to /reset-password', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null })
    await supabaseAuthService.requestPasswordReset({ email: 'a@b.test' })
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.test', {
      redirectTo: `${window.location.origin}/reset-password`,
    })
  })

  it('reports failures with our own copy, not the server text', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: new AuthRetryableFetchError('Failed to fetch', 0),
    })
    await expect(
      supabaseAuthService.requestPasswordReset({ email: 'a@b.test' }),
    ).rejects.toMatchObject({ code: 'network' })
  })
})

describe('updatePassword', () => {
  it('sets the new password on the current session', async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: null })
    await supabaseAuthService.updatePassword({ password: 'pw-long-enough' })
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'pw-long-enough' })
  })

  it('reports an expired reset session as an expired link', async () => {
    auth.updateUser.mockResolvedValue({
      data: {},
      error: new AuthApiError('Auth session missing', 401, 'session_not_found'),
    })
    await expect(
      supabaseAuthService.updatePassword({ password: 'pw-long-enough' }),
    ).rejects.toMatchObject({ code: 'auth' })
    await expect(
      supabaseAuthService.updatePassword({ password: 'pw-long-enough' }),
    ).rejects.toThrow(/has expired/)
  })

  it('maps a thrown failure as well as a returned one', async () => {
    auth.updateUser.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(
      supabaseAuthService.updatePassword({ password: 'pw-long-enough' }),
    ).rejects.toMatchObject({ code: 'network' })
  })
})

describe('signOut', () => {
  const offline = () => new AuthRetryableFetchError('Failed to fetch', 0)

  it('resolves on success, revoking the session everywhere', async () => {
    auth.signOut.mockResolvedValue({ error: null })
    await expect(supabaseAuthService.signOut()).resolves.toBeUndefined()
    expect(auth.signOut).toHaveBeenCalledTimes(1)
    expect(auth.signOut).toHaveBeenCalledWith()
    expect(auth.getSession).not.toHaveBeenCalled()
  })

  // What supabase-js really does offline with scope 'local': it clears the stored session first,
  // then sends POST /logout?scope=local, which fails, so the call returns a network error.
  it('resolves when the local sign-out reports a network error after clearing the session', async () => {
    auth.signOut
      .mockResolvedValueOnce({ error: offline() })
      .mockResolvedValueOnce({ error: offline() })
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    await expect(supabaseAuthService.signOut()).resolves.toBeUndefined()
    expect(auth.signOut).toHaveBeenCalledTimes(2)
    expect(auth.signOut).toHaveBeenLastCalledWith({ scope: 'local' })
    expect(auth.getSession).toHaveBeenCalledTimes(1)
  })

  it('resolves when the local sign-out succeeds outright', async () => {
    auth.signOut.mockResolvedValueOnce({ error: offline() }).mockResolvedValueOnce({ error: null })
    await expect(supabaseAuthService.signOut()).resolves.toBeUndefined()
    expect(auth.signOut).toHaveBeenLastCalledWith({ scope: 'local' })
    expect(auth.getSession).not.toHaveBeenCalled()
  })

  it('falls back to a local sign-out when the first request throws', async () => {
    auth.signOut
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ error: offline() })
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null })
    await expect(supabaseAuthService.signOut()).resolves.toBeUndefined()
    expect(auth.signOut).toHaveBeenLastCalledWith({ scope: 'local' })
  })

  it('throws if the local call reports a network error and the session is still stored', async () => {
    auth.signOut
      .mockResolvedValueOnce({ error: offline() })
      .mockResolvedValueOnce({ error: offline() })
    auth.getSession.mockResolvedValue({
      data: { session: { user: fakeUser() } },
      error: null,
    })
    await expect(supabaseAuthService.signOut()).rejects.toMatchObject({ code: 'network' })
  })

  it('throws if the stored session cannot be checked', async () => {
    auth.signOut
      .mockResolvedValueOnce({ error: offline() })
      .mockResolvedValueOnce({ error: offline() })
    auth.getSession.mockResolvedValue({ data: { session: null }, error: offline() })
    await expect(supabaseAuthService.signOut()).rejects.toMatchObject({ code: 'network' })
    auth.signOut
      .mockResolvedValueOnce({ error: offline() })
      .mockResolvedValueOnce({ error: offline() })
    auth.getSession.mockRejectedValue(new Error('storage broke'))
    await expect(supabaseAuthService.signOut()).rejects.toMatchObject({ code: 'network' })
  })

  it('throws when both calls fail with a non-network error', async () => {
    auth.signOut
      .mockResolvedValueOnce({ error: offline() })
      .mockResolvedValueOnce({ error: new AuthApiError('broken', 500, undefined) })
    await expect(supabaseAuthService.signOut()).rejects.toMatchObject({ name: 'AppError' })
    expect(auth.signOut).toHaveBeenCalledTimes(2)
    expect(auth.getSession).not.toHaveBeenCalled()
  })

  it('throws a non-network error from the local call, even if it was thrown', async () => {
    auth.signOut
      .mockResolvedValueOnce({ error: offline() })
      .mockRejectedValueOnce(new Error('storage is full'))
    await expect(supabaseAuthService.signOut()).rejects.toMatchObject({ name: 'AppError' })
    expect(auth.getSession).not.toHaveBeenCalled()
  })

  it('does not fall back when the first failure is not a network error', async () => {
    auth.signOut.mockResolvedValue({
      error: new AuthApiError('Too many requests', 429, 'over_request_rate_limit'),
    })
    await expect(supabaseAuthService.signOut()).rejects.toMatchObject({ code: 'rate_limited' })
    expect(auth.signOut).toHaveBeenCalledTimes(1)
  })
})

describe('onChange', () => {
  function subscribe() {
    const unsubscribe = vi.fn()
    let handler: StateCallback = () => {}
    auth.onAuthStateChange.mockImplementation((callback: StateCallback) => {
      handler = callback
      return { data: { subscription: { unsubscribe } } }
    })
    const seen: Array<[string, unknown]> = []
    const stop = supabaseAuthService.onChange((event, user) => seen.push([event, user]))
    return {
      emit: (event: string, user: User | null) => handler(event, user ? { user } : null),
      seen,
      stop,
      unsubscribe,
    }
  }

  const mapped = { id: 'user-1', email: 'test.user@example.test', displayName: 'Test User' }

  it('maps the events we care about', () => {
    const { emit, seen } = subscribe()
    emit('INITIAL_SESSION', null)
    emit('INITIAL_SESSION', fakeUser())
    emit('SIGNED_IN', fakeUser())
    emit('USER_UPDATED', fakeUser())
    emit('PASSWORD_RECOVERY', fakeUser())
    emit('SIGNED_OUT', null)
    expect(seen).toEqual([
      ['INITIAL', null],
      ['INITIAL', mapped],
      ['SIGNED_IN', mapped],
      ['USER_UPDATED', mapped],
      ['PASSWORD_RECOVERY', mapped],
      ['SIGNED_OUT', null],
    ])
  })

  it('ignores token refreshes', () => {
    const { emit, seen } = subscribe()
    emit('TOKEN_REFRESHED', fakeUser())
    expect(seen).toEqual([])
  })

  it('calls back synchronously, never awaiting anything inside the Supabase callback', () => {
    const { emit, seen } = subscribe()
    emit('SIGNED_IN', fakeUser())
    expect(seen).toHaveLength(1)
  })

  it('unsubscribes', () => {
    const { stop, unsubscribe } = subscribe()
    stop()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })
})
