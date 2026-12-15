import { describe, expect, it } from 'vitest'
import { formatMemberSince } from './member-since'

describe('formatMemberSince', () => {
  it('gives the month and year in en-GB', () => {
    expect(formatMemberSince('2026-10-15T09:00:00Z')).toBe('October 2026')
  })

  it('gives nothing for a missing or unreadable date', () => {
    expect(formatMemberSince(null)).toBeNull()
    expect(formatMemberSince('')).toBeNull()
    expect(formatMemberSince('nope')).toBeNull()
  })
})
