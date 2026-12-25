import { vi } from 'vitest'
import type { AuthChangeEvent, AuthService, AuthUser } from '@/features/auth'

export const TEST_USER: AuthUser = {
  id: 'user-1',
  email: 'test.user@example.test',
  displayName: 'Test User',
}

type Listener = (event: AuthChangeEvent, user: AuthUser | null) => void

/**
 * A controllable AuthService for tests. `onChange` emits INITIAL (asynchronously, like the real
 * one) with `initialUser`; call `emit` to simulate later changes. `signIn` and `signOut` behave
 * like the real thing by default: they resolve, then the session change arrives via `onChange`.
 */
export class FakeAuthService implements AuthService {
  subscribeCount = 0
  unsubscribeCount = 0
  /** Who `signIn` / a successful sign-up signs in. */
  signInAs: AuthUser = TEST_USER

  signIn = vi.fn<AuthService['signIn']>(() => {
    this.emit('SIGNED_IN', this.signInAs)
    return Promise.resolve()
  })
  signUp = vi.fn<AuthService['signUp']>(() => Promise.resolve({ status: 'confirmation_required' }))
  signOut = vi.fn<AuthService['signOut']>(() => {
    this.emit('SIGNED_OUT', null)
    return Promise.resolve()
  })
  requestPasswordReset = vi.fn<AuthService['requestPasswordReset']>(() => Promise.resolve())
  updatePassword = vi.fn<AuthService['updatePassword']>(() => Promise.resolve())

  private listeners = new Set<Listener>()

  private initialUser: AuthUser | null
  private autoInitial: boolean
  private recovery: boolean

  constructor(
    initialUser: AuthUser | null = null,
    /** Set false to stay in `loading` until `emit('INITIAL', ...)` is called. */
    autoInitial = true,
    /** True when the session came from a password-reset link: PASSWORD_RECOVERY precedes INITIAL. */
    recovery = false,
  ) {
    this.initialUser = initialUser
    this.autoInitial = autoInitial
    this.recovery = recovery
  }

  onChange(callback: Listener) {
    this.subscribeCount += 1
    this.listeners.add(callback)
    if (this.autoInitial) {
      queueMicrotask(() => {
        if (!this.listeners.has(callback)) return
        if (this.recovery && this.initialUser) callback('PASSWORD_RECOVERY', this.initialUser)
        callback('INITIAL', this.initialUser)
      })
    }
    return () => {
      this.unsubscribeCount += 1
      this.listeners.delete(callback)
    }
  }

  emit(event: AuthChangeEvent, user: AuthUser | null) {
    for (const listener of [...this.listeners]) listener(event, user)
  }

  get listenerCount() {
    return this.listeners.size
  }
}
