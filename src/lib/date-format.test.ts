import { describe, expect, it } from 'vitest'
import { formatDateTime, formatShortDay, formatWeekRange } from './date-format'

describe('formatDateTime', () => {
  it('shows a moment as a short date and a 12-hour time', () => {
    expect(formatDateTime('2026-12-15T10:00:00Z')).toMatch(/^15 Dec, \d{1,2}:\d{2}\s?[ap]m$/i)
  })

  it('shows a neutral word for input that is not a date', () => {
    expect(formatDateTime('not a date')).toBe('Unknown time')
  })
})

describe('formatShortDay', () => {
  it('does not shift with the time zone', () => {
    expect(formatShortDay('2026-12-14')).toBe('14 Dec')
    expect(formatShortDay('2026-01-01')).toBe('1 Jan')
  })

  it('shows a neutral word for input that is not a day', () => {
    expect(formatShortDay('soon')).toBe('Unknown day')
  })
})

describe('formatWeekRange', () => {
  it('names the Monday to Sunday of a week', () => {
    expect(formatWeekRange('2026-12-14')).toBe('14 to 20 Dec')
  })

  it('names both months when the week crosses one', () => {
    expect(formatWeekRange('2026-12-28')).toBe('28 Dec to 3 Jan')
    expect(formatWeekRange('2026-11-30')).toBe('30 Nov to 6 Dec')
  })

  it('shows a neutral word for input that is not a day', () => {
    expect(formatWeekRange('soon')).toBe('Unknown week')
  })
})
