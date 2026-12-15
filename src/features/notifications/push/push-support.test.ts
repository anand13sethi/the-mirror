import { describe, expect, it } from 'vitest'
import { pushSupportFor, type PushEnvironment } from './push-support'

const DESKTOP: PushEnvironment = {
  serviceWorker: true,
  pushManager: true,
  notification: true,
  standalone: false,
  ios: false,
}

describe('pushSupportFor', () => {
  it('is supported in a desktop browser with push, notifications and a service worker', () => {
    expect(pushSupportFor(DESKTOP)).toBe('supported')
  })

  it('is unsupported when any of the three browser features is missing', () => {
    expect(pushSupportFor({ ...DESKTOP, serviceWorker: false })).toBe('unsupported')
    expect(pushSupportFor({ ...DESKTOP, pushManager: false })).toBe('unsupported')
    expect(pushSupportFor({ ...DESKTOP, notification: false })).toBe('unsupported')
  })

  it('asks an iPhone or iPad in a browser tab to add the app to the Home Screen first', () => {
    expect(pushSupportFor({ ...DESKTOP, ios: true, standalone: false })).toBe('needs-home-screen')
    // Even when the tab reports push, Safari in a tab does not deliver it.
    expect(pushSupportFor({ ...DESKTOP, ios: true, standalone: false, pushManager: false })).toBe(
      'needs-home-screen',
    )
  })

  it('is supported on an iPhone once the app runs from the Home Screen', () => {
    expect(pushSupportFor({ ...DESKTOP, ios: true, standalone: true })).toBe('supported')
  })
})
