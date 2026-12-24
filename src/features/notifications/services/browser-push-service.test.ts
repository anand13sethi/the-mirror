import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import {
  applicationServerKeyBytes,
  createBrowserPushService,
  type PushDeps,
} from './browser-push-service'

const ENDPOINT = 'https://push.example.test/send/device-a'
// A fake public key of the right shape (65 bytes, base64url, starts with "B"). Not a real key.
const VAPID_KEY = `B${'A'.repeat(86)}`

type FakeSubscription = {
  endpoint: string
  toJSON: () => { endpoint: string; keys: { p256dh: string; auth: string } }
  unsubscribe: () => Promise<boolean>
}

/** Each fake keeps its own unsubscribe mock, so tests assert on a variable, not a method. */
function subscriptionFor(
  endpoint: string,
  unsubscribe = vi.fn(() => Promise.resolve(true)),
): FakeSubscription {
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: 'FakeP256dh', auth: 'FakeAuth' } }),
    unsubscribe,
  }
}

/** A registration whose push manager keeps one subscription, as a browser would. */
function fakeRegistration(existing: FakeSubscription | null) {
  let current = existing
  const getSubscription = vi.fn(() => Promise.resolve(current))
  const unsubscribeNew = vi.fn(() => Promise.resolve(true))
  const subscribe = vi.fn(() => {
    current = subscriptionFor(ENDPOINT, unsubscribeNew)
    return Promise.resolve(current)
  })
  const showNotification = vi.fn((title: string, options?: NotificationOptions) => {
    void title
    void options
    return Promise.resolve()
  })
  const registration = { pushManager: { getSubscription, subscribe }, showNotification }
  return {
    registration: registration as unknown as ServiceWorkerRegistration,
    subscribe,
    unsubscribeNew,
    showNotification,
  }
}

type FakeDepsOptions = {
  permission?: NotificationPermission
  existing?: FakeSubscription | null
  saveError?: unknown
  removeError?: unknown
}

function fakeDeps({
  permission = 'granted',
  existing = null,
  saveError = null,
  removeError = null,
}: FakeDepsOptions = {}) {
  const { registration, subscribe, unsubscribeNew, showNotification } = fakeRegistration(existing)
  const requestPermission = vi.fn(() => Promise.resolve(permission))
  const saveSubscription = vi.fn(() => Promise.resolve({ error: saveError }))
  const removeSubscription = vi.fn(() => Promise.resolve({ error: removeError }))
  const deps: PushDeps = {
    registration: vi.fn(() => Promise.resolve(registration)),
    requestPermission,
    saveSubscription,
    removeSubscription,
  }
  return {
    deps,
    subscribe,
    unsubscribeNew,
    showNotification,
    requestPermission,
    saveSubscription,
    removeSubscription,
  }
}

describe('applicationServerKeyBytes', () => {
  it('decodes a base64url public key to its 65 bytes', () => {
    const bytes = applicationServerKeyBytes(VAPID_KEY)
    expect(bytes.length).toBe(65)
    expect(bytes[0]).toBe(4)
  })
})

describe('currentEndpoint', () => {
  it('is null when this browser has no subscription, and the endpoint when it has one', async () => {
    const none = fakeDeps()
    expect(await createBrowserPushService(none.deps).currentEndpoint()).toBeNull()
    const some = fakeDeps({ existing: subscriptionFor(ENDPOINT) })
    expect(await createBrowserPushService(some.deps).currentEndpoint()).toBe(ENDPOINT)
  })
})

describe('currentEndpoint saves an existing subscription', () => {
  it('saves it for the person now signed in, so a shared browser follows them', async () => {
    const { deps, saveSubscription } = fakeDeps({ existing: subscriptionFor(ENDPOINT) })
    await createBrowserPushService(deps).currentEndpoint()
    expect(saveSubscription).toHaveBeenCalledWith({
      p_endpoint: ENDPOINT,
      p_p256dh: 'FakeP256dh',
      p_auth: 'FakeAuth',
    })
  })

  it('reports the database error rather than showing a subscription that is not saved', async () => {
    const { deps } = fakeDeps({ existing: subscriptionFor(ENDPOINT), saveError: new Error('down') })
    await expect(createBrowserPushService(deps).currentEndpoint()).rejects.toBeInstanceOf(AppError)
  })

  it('saves nothing when there is no subscription', async () => {
    const { deps, saveSubscription } = fakeDeps()
    await createBrowserPushService(deps).currentEndpoint()
    expect(saveSubscription).not.toHaveBeenCalled()
  })
})

describe('enable', () => {
  it('asks for permission, subscribes with the public key, and saves the subscription', async () => {
    const { deps, subscribe, requestPermission, saveSubscription } = fakeDeps()
    await createBrowserPushService(deps).enable(VAPID_KEY)
    expect(requestPermission).toHaveBeenCalledTimes(1)
    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKeyBytes(VAPID_KEY),
    })
    expect(saveSubscription).toHaveBeenCalledWith({
      p_endpoint: ENDPOINT,
      p_p256dh: 'FakeP256dh',
      p_auth: 'FakeAuth',
    })
  })

  it('shows a local notification through the service worker, as proof that it works', async () => {
    const { deps, showNotification } = fakeDeps()
    await createBrowserPushService(deps).enable(VAPID_KEY)
    expect(showNotification).toHaveBeenCalledTimes(1)
    expect(showNotification).toHaveBeenCalledWith(
      'The Mirror',
      expect.objectContaining({ body: "You're set. We'll nag you at 11 PM.", tag: 'push-enabled' }),
    )
  })

  it('is still on when the browser refuses to show that notification', async () => {
    const { deps, showNotification, unsubscribeNew } = fakeDeps()
    showNotification.mockRejectedValueOnce(new Error('not allowed'))
    await expect(createBrowserPushService(deps).enable(VAPID_KEY)).resolves.toBeUndefined()
    expect(unsubscribeNew).not.toHaveBeenCalled()
  })

  it('shows nothing when the subscription could not be saved', async () => {
    const { deps, showNotification } = fakeDeps({ saveError: new Error('down') })
    await createBrowserPushService(deps)
      .enable(VAPID_KEY)
      .catch(() => undefined)
    expect(showNotification).not.toHaveBeenCalled()
  })

  it('subscribes nothing and saves nothing when permission is refused', async () => {
    const { deps, subscribe, saveSubscription } = fakeDeps({ permission: 'denied' })
    const error = await createBrowserPushService(deps)
      .enable(VAPID_KEY)
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).message).toMatch(/blocked/)
    expect(subscribe).not.toHaveBeenCalled()
    expect(saveSubscription).not.toHaveBeenCalled()
  })

  it('unsubscribes the browser again when the database refuses to save it', async () => {
    const { deps, unsubscribeNew } = fakeDeps({ saveError: new Error('database refused') })
    await expect(createBrowserPushService(deps).enable(VAPID_KEY)).rejects.toBeInstanceOf(AppError)
    expect(unsubscribeNew).toHaveBeenCalledTimes(1)
  })
})

describe('disable', () => {
  it('removes the database row first, then unsubscribes the browser', async () => {
    const unsubscribe = vi.fn(() => Promise.resolve(true))
    const { deps, removeSubscription } = fakeDeps({
      existing: subscriptionFor(ENDPOINT, unsubscribe),
    })
    await createBrowserPushService(deps).disable()
    expect(removeSubscription).toHaveBeenCalledWith({ p_endpoint: ENDPOINT })
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('keeps the browser subscribed when the removal fails, so the screen stays true', async () => {
    const unsubscribe = vi.fn(() => Promise.resolve(true))
    const { deps } = fakeDeps({
      existing: subscriptionFor(ENDPOINT, unsubscribe),
      removeError: new Error('network down'),
    })
    await expect(createBrowserPushService(deps).disable()).rejects.toBeInstanceOf(AppError)
    expect(unsubscribe).not.toHaveBeenCalled()
  })

  it('does nothing when this browser was never subscribed', async () => {
    const { deps, removeSubscription } = fakeDeps()
    await createBrowserPushService(deps).disable()
    expect(removeSubscription).not.toHaveBeenCalled()
  })
})
