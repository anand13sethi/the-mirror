import { describe, expect, it } from 'vitest'
import { formatStreak, weekLabel } from './format'

describe('formatStreak', () => {
  it('reads weeks in the singular, the plural, and zero', () => {
    expect(formatStreak(0)).toBe('No streak yet')
    expect(formatStreak(1)).toBe('1 week')
    expect(formatStreak(3)).toBe('3 weeks')
  })
})

describe('weekLabel', () => {
  it('names the Monday to Sunday of the week', () => {
    expect(weekLabel('2026-11-02')).toBe('2 Nov to 8 Nov')
  })
})
