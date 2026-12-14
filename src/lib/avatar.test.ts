import { describe, expect, it } from 'vitest'
import { AVATAR_TONES, getAvatarTone, getInitials } from '@/lib/avatar'

describe('getAvatarTone', () => {
  it('is deterministic and ignores case and surrounding whitespace', () => {
    expect(getAvatarTone('Member A')).toBe(getAvatarTone('Member A'))
    expect(getAvatarTone(' member a ')).toBe(getAvatarTone('Member A'))
  })

  it('always returns a palette tone', () => {
    for (const seed of ['', 'You', 'Member B', 'Élodie', '🙂', 'x'.repeat(500)]) {
      expect(AVATAR_TONES).toContain(getAvatarTone(seed))
    }
  })

  it('spreads different names across the palette', () => {
    const tones = new Set(
      ['Member A', 'Member B', 'Member C', 'You', 'Your Name', 'Candidate'].map(getAvatarTone),
    )
    expect(tones.size).toBeGreaterThan(1)
  })
})

describe('getInitials', () => {
  it('uses the first and last word', () => {
    expect(getInitials('Member A')).toBe('MA')
    expect(getInitials('  member  of the group ')).toBe('MG')
  })

  it('uses the first two letters of a single word', () => {
    expect(getInitials('You')).toBe('YO')
    expect(getInitials('x')).toBe('X')
  })

  it('falls back to a placeholder for an empty name', () => {
    expect(getInitials('   ')).toBe('?')
  })
})
