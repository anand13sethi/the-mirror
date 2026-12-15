import { vi } from 'vitest'
import type { PushService } from '@/features/notifications'

type Data = {
  /** This browser's endpoint, or null when it is not subscribed. */
  endpoint?: string | null
}

/** A controllable PushService for tests. It answers with the given endpoint; every call is a spy. */
export function fakePushService({ endpoint = null }: Data = {}) {
  let current = endpoint
  return {
    currentEndpoint: vi.fn<PushService['currentEndpoint']>(() => Promise.resolve(current)),
    enable: vi.fn<PushService['enable']>(() => {
      current = 'https://push.example.test/send/fake-device'
      return Promise.resolve()
    }),
    disable: vi.fn<PushService['disable']>(() => {
      current = null
      return Promise.resolve()
    }),
  }
}
