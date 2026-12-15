import { describe, expect, it } from 'vitest'
import { formatChange, formatStreak, NOT_LOGGED, weekLabel } from './format'

describe('formatChange', () => {
  it('shows a blank reading as not logged, never as a zero', () => {
    expect(formatChange(null, ' kg')).toBe(NOT_LOGGED)
    expect(formatChange(null, '%')).toBe('not logged')
  })

  it('signs a change to one decimal place with its unit', () => {
    expect(formatChange(-0.5, ' kg')).toBe('-0.5 kg')
    expect(formatChange(1.25, ' cm')).toBe('+1.3 cm')
    expect(formatChange(-0.5, '%')).toBe('-0.5%')
  })

  it('shows a change that rounds to nothing as zero, with no sign', () => {
    expect(formatChange(0, ' kg')).toBe('0.0 kg')
    expect(formatChange(-0.04, ' kg')).toBe('0.0 kg')
  })
})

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
