import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakePushService } from '@/test/fake-push-service'
import { forgetThisDevice } from './forget-this-device'

/** jsdom has no service worker container: a small stand-in with the one call the helper makes. */
function withServiceWorker(registration: unknown) {
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { getRegistration: () => Promise.resolve(registration) },
    configurable: true,
  })
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker')
  vi.useRealTimers()
})

describe('forgetThisDevice', () => {
  it('removes this device subscription before signing out', async () => {
    withServiceWorker({})
    const push = fakePushService({ endpoint: 'https://fcm.googleapis.com/fcm/send/device-a' })
    await forgetThisDevice(push)
    expect(push.disable).toHaveBeenCalledTimes(1)
  })

  it('does nothing in a browser with no service worker, or none registered', async () => {
    const push = fakePushService()
    await forgetThisDevice(push)
    withServiceWorker(undefined)
    await forgetThisDevice(push)
    expect(push.disable).not.toHaveBeenCalled()
  })

  it('never fails the sign-out when removing the device fails', async () => {
    withServiceWorker({})
    const push = fakePushService()
    push.disable.mockRejectedValueOnce(new Error('offline'))
    await expect(forgetThisDevice(push)).resolves.toBeUndefined()
  })

  it('stops waiting after a few seconds', async () => {
    vi.useFakeTimers()
    withServiceWorker({})
    const push = fakePushService()
    push.disable.mockImplementationOnce(() => new Promise<void>(() => undefined))
    const done = vi.fn()
    void forgetThisDevice(push).then(done)
    await vi.advanceTimersByTimeAsync(2000)
    expect(done).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1500)
    expect(done).toHaveBeenCalled()
  })
})
