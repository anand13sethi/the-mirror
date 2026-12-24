import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearSignedUrls,
  forgetSignedUrl,
  freshSignedUrl,
  rememberSignedUrl,
  restoreSignedUrls,
  SIGNED_URL_REFRESH_MARGIN_MS,
  SIGNED_URL_STORAGE_KEY,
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

  describe('kept on the device', () => {
    /** Lets the one write that follows a burst of changes happen. */
    const written = () => Promise.resolve()

    afterEach(() => {
      vi.restoreAllMocks()
      window.localStorage.clear()
    })

    it('writes each link with its expiry, in one write for a burst', async () => {
      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', Date.now() + HOUR)
      rememberSignedUrl('user-1', 'user-1/b.webp', 'https://x/b', Date.now() + HOUR)
      await written()
      expect(setItem).toHaveBeenCalledTimes(1)
      const stored = JSON.parse(
        window.localStorage.getItem(SIGNED_URL_STORAGE_KEY) ?? '{}',
      ) as Record<string, unknown>
      expect(Object.keys(stored)).toHaveLength(2)
      expect(Object.values(stored)[0]).toMatchObject({ url: 'https://x/a' })
    })

    it('reuses a link that was valid when the app closed, after a restart', async () => {
      rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', Date.now() + HOUR)
      await written()
      restoreSignedUrls()
      expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBe('https://x/a')
    })

    it('drops a link that expired while the app was closed, without a sound', async () => {
      rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', Date.now() + HOUR)
      await written()
      restoreSignedUrls(Date.now() + 2 * HOUR)
      expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBeNull()
    })

    it('forgets a photo whose link failed, on the device too', async () => {
      rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', Date.now() + HOUR)
      rememberSignedUrl('user-1', 'user-1/b.webp', 'https://x/b', Date.now() + HOUR)
      await written()
      forgetSignedUrl('user-1', 'user-1/a.webp')
      await written()
      restoreSignedUrls()
      expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBeNull()
      expect(freshSignedUrl('user-1', 'user-1/b.webp')).toBe('https://x/b')
    })

    it('clears the copy on the device on sign-out', async () => {
      rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', Date.now() + HOUR)
      await written()
      clearSignedUrls()
      expect(window.localStorage.getItem(SIGNED_URL_STORAGE_KEY)).toBeNull()
      restoreSignedUrls()
      expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBeNull()
    })

    it('ignores a copy that cannot be read', () => {
      window.localStorage.setItem(SIGNED_URL_STORAGE_KEY, '{not json')
      restoreSignedUrls()
      expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBeNull()
      window.localStorage.setItem(
        SIGNED_URL_STORAGE_KEY,
        JSON.stringify({ 'user-1\nuser-1/a.webp': { url: 5, expiresAt: 'soon' } }),
      )
      restoreSignedUrls()
      expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBeNull()
    })

    it('keeps working from memory when storage is full or blocked', async () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('full', 'QuotaExceededError')
      })
      rememberSignedUrl('user-1', 'user-1/a.webp', 'https://x/a', Date.now() + HOUR)
      await written()
      expect(freshSignedUrl('user-1', 'user-1/a.webp')).toBe('https://x/a')
    })
  })
})
