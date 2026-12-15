import { describe, expect, it, vi } from 'vitest'
import { unconfiguredAuthService } from './unconfigured-auth-service'

describe('unconfiguredAuthService', () => {
  it('emits INITIAL with no user, asynchronously', async () => {
    const callback = vi.fn()
    unconfiguredAuthService.onChange(callback)
    expect(callback).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(callback).toHaveBeenCalledExactlyOnceWith('INITIAL', null)
  })

  it('does not emit after unsubscribing', async () => {
    const callback = vi.fn()
    unconfiguredAuthService.onChange(callback)()
    await Promise.resolve()
    expect(callback).not.toHaveBeenCalled()
  })

  it('rejects every mutating call with an unconfigured error', async () => {
    const input = { email: 'a@b.test', password: 'pw', displayName: 'A' }
    await expect(unconfiguredAuthService.signIn(input)).rejects.toMatchObject({
      code: 'unconfigured',
    })
    await expect(unconfiguredAuthService.signUp(input)).rejects.toMatchObject({
      code: 'unconfigured',
    })
    await expect(unconfiguredAuthService.signOut()).rejects.toMatchObject({ code: 'unconfigured' })
    await expect(
      unconfiguredAuthService.requestPasswordReset({ email: 'a@b.test' }),
    ).rejects.toMatchObject({ code: 'unconfigured' })
    await expect(
      unconfiguredAuthService.updatePassword({ password: 'pw-long-enough' }),
    ).rejects.toMatchObject({ code: 'unconfigured' })
  })
})
