import { afterEach, describe, expect, it } from 'vitest'
import {
  clearSignedUrls,
  forgetSignedUrl,
  freshSignedUrl,
  rememberSignedUrl,
  SIGNED_URL_REFRESH_MARGIN_MS,
} from './signed-url-cache'

const HOUR = 60 * 60_000
const NOW = Date.parse('2026-12-16T10:00:00Z')

afterEach(clearSignedUrls)

describe('signed-url-cache', () => {
  it('forgets one photo link, so the next read signs it again', () => {
    rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', NOW + HOUR)
    rememberSignedUrl('user-1', 'user-1/b.webp', 'https://x/b', NOW + HOUR)
    forgetSignedUrl('user-1', 'user-1/a.webp')
    expect(freshSignedUrl('user-1', 'user-1/a.webp', NOW)).toBeNull()
    expect(freshSignedUrl('user-1', 'user-1/b.webp', NOW)).toBe('https://x/b')
  })

  it('reuses a link that is well within its life', () => {
    rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', NOW + HOUR)
    expect(freshSignedUrl('user-1', 'user-1/a.webp', NOW)).toBe('https://x/a')
  })

  it('stops reusing a link in its last refresh margin', () => {
    rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', NOW + HOUR)
    const almostExpired = NOW + HOUR - SIGNED_URL_REFRESH_MARGIN_MS + 1
    expect(freshSignedUrl('user-1', 'user-1/a.webp', almostExpired)).toBeNull()
  })

  it('never serves one person’s link to another', () => {
    rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', NOW + HOUR)
    expect(freshSignedUrl('user-2', 'user-1/a.webp', NOW)).toBeNull()
  })

  it('forgets everything on clear', () => {
    rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', NOW + HOUR)
    clearSignedUrls()
    expect(freshSignedUrl('user-1', 'user-1/a.webp', NOW)).toBeNull()
  })
})
