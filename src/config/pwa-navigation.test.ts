import { describe, expect, it } from 'vitest'
import { NAVIGATION_FALLBACK_DENYLIST, servesAppShell } from '@/config/pwa-navigation'

describe('service worker navigation denylist', () => {
  it.each([
    '/',
    '/home',
    '/group?x=1',
    '/login?verified=1&code=abc.def',
    '/login?next=%2Fu%2Fjane.doe',
    '/login?next=%2Flogo.png', // an extension inside the query string is not a file request
    '/u/jane.doe', // a future dotted route still gets the shell
    '/u/jane.doe.jr',
    '/some/deep/link',
  ])('serves the app shell for %s', (url) => {
    expect(servesAppShell(url)).toBe(true)
  })

  it.each([
    '/assets/x.js',
    '/assets/missing-abc123.js',
    '/assets/anything', // under /assets/ even without an extension
    '/robots.txt',
    '/pwa-192x192.png',
    '/favicon.ico',
    '/sw.js',
    '/workbox-2fbc6a65.js',
    '/manifest.webmanifest',
    '/logo.svg?v=2',
    '/FAVICON.ICO',
  ])('sends %s to the network', (url) => {
    expect(servesAppShell(url)).toBe(false)
  })

  it('is a list of RegExp as Workbox expects', () => {
    expect(NAVIGATION_FALLBACK_DENYLIST.every((p) => p instanceof RegExp)).toBe(true)
  })
})
