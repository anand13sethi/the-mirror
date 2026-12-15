import { describe, expect, it } from 'vitest'
import { cleanDisplayName, DISPLAY_NAME_MAX, displayNameSchema } from './display-name'

function check(displayName: string) {
  return displayNameSchema.safeParse({ displayName })
}

describe('displayNameSchema', () => {
  it('accepts a name and trims the spaces around it', () => {
    const result = check('  Dana Lee  ')
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.displayName).toBe('Dana Lee')
  })

  it('rejects an empty name and a name made only of spaces', () => {
    expect(check('')).toMatchObject({ success: false })
    expect(check('   \t  ')).toMatchObject({ success: false })
    const result = check('   ')
    if (!result.success) expect(result.error.issues[0]?.message).toBe('Enter a display name.')
  })

  it('accepts exactly 40 characters and rejects 41', () => {
    expect(check('a'.repeat(DISPLAY_NAME_MAX)).success).toBe(true)
    const result = check('a'.repeat(DISPLAY_NAME_MAX + 1))
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe('Use 40 characters or fewer.')
    }
  })

  it('counts characters the way the database does (code points, not UTF-16 units)', () => {
    // Forty emoji: 80 UTF-16 units, but 40 characters for Postgres char_length.
    expect(check('😀'.repeat(DISPLAY_NAME_MAX)).success).toBe(true)
    expect(check('😀'.repeat(DISPLAY_NAME_MAX + 1)).success).toBe(false)
  })

  it('treats a name made only of invisible marks as empty', () => {
    expect(check('\u200b\u200b')).toMatchObject({ success: false })
  })

  it('checks the length after trimming, not before', () => {
    expect(check(`   ${'a'.repeat(DISPLAY_NAME_MAX)}   `).success).toBe(true)
  })
})

describe('cleanDisplayName', () => {
  it('removes spaces, tabs, line breaks and invisible marks from both ends only', () => {
    expect(cleanDisplayName('\t\u200b Dana \u200e\n')).toBe('Dana')
    expect(cleanDisplayName('Dana Lee')).toBe('Dana Lee')
    expect(cleanDisplayName('\u00a0\u3000')).toBe('')
  })
})
