import { describe, expect, it } from 'vitest'
import {
  addDays,
  isCheckinOpen,
  istDay,
  istDayStart,
  istWeekDays,
  istWeekStart,
  msUntilNextIstBoundary,
} from './ist'

describe('istDay', () => {
  it('uses the IST calendar day, not the UTC one', () => {
    // 18:29:59 UTC is 23:59:59 in IST on the same day.
    expect(istDay(new Date('2026-12-15T18:29:59Z'))).toBe('2026-12-15')
    // 18:30:00 UTC is midnight in IST, so the next day.
    expect(istDay(new Date('2026-12-15T18:30:00Z'))).toBe('2026-12-16')
  })

  it('crosses into a new year and month correctly', () => {
    expect(istDay(new Date('2026-12-31T19:00:00Z'))).toBe('2027-01-01')
  })
})

describe('addDays', () => {
  it('moves across month and year ends in both directions', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
  })
})

describe('istWeekStart', () => {
  // 2026-12-15 is a Tuesday, so its week starts on Monday 2026-12-14.
  it.each([
    ['2026-12-14', '2026-12-14'], // Monday starts its own week
    ['2026-12-15', '2026-12-14'], // Tuesday
    ['2026-12-20', '2026-12-14'], // Sunday ends the week
    ['2026-12-21', '2026-12-21'], // the next Monday
  ])('the week containing %s starts on %s', (day, start) => {
    expect(istWeekStart(day)).toBe(start)
  })
})

describe('istWeekDays', () => {
  it('lists seven days from Monday to Sunday', () => {
    expect(istWeekDays('2026-12-14')).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ])
  })
})

describe('istDayStart', () => {
  it('is IST midnight, which is 18:30 UTC the day before', () => {
    expect(istDayStart('2026-12-15')).toBe('2026-12-14T18:30:00.000Z')
  })
})

describe('isCheckinOpen', () => {
  // 23:55 IST is 18:25 UTC.
  it('is open at 23:54:59 IST, closed at 23:55:00, and open again at midnight', () => {
    expect(isCheckinOpen(new Date('2026-12-15T18:24:59Z'))).toBe(true)
    expect(isCheckinOpen(new Date('2026-12-15T18:25:00Z'))).toBe(false)
    expect(isCheckinOpen(new Date('2026-12-15T18:29:59Z'))).toBe(false)
    expect(isCheckinOpen(new Date('2026-12-15T18:30:00Z'))).toBe(true)
  })

  it('is open through the day', () => {
    expect(isCheckinOpen(new Date('2026-12-15T00:00:00Z'))).toBe(true)
    expect(isCheckinOpen(new Date('2026-12-15T12:00:00Z'))).toBe(true)
  })
})

describe('msUntilNextIstBoundary', () => {
  it('counts down to the cut-off, then to midnight, then to the next cut-off', () => {
    expect(msUntilNextIstBoundary(new Date('2026-12-15T18:24:00Z'))).toBe(60_000)
    expect(msUntilNextIstBoundary(new Date('2026-12-15T18:25:00Z'))).toBe(5 * 60_000)
    expect(msUntilNextIstBoundary(new Date('2026-12-15T18:29:59.500Z'))).toBe(500)
    // Right after midnight IST the next boundary is 23:55, one minute short of a day away.
    expect(msUntilNextIstBoundary(new Date('2026-12-15T18:30:00Z'))).toBe(
      23 * 3_600_000 + 55 * 60_000,
    )
  })
})
