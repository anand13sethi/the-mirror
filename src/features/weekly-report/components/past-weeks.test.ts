import { describe, expect, it } from 'vitest'
import { formatWeekRange, pastWeeksFrom, PAST_WEEKS_LIMIT } from './past-weeks'
import type { OwnReportLine } from '../types'

// Fake numbers only.
function line(weekStart: string, targetsHit: number, streak: number): OwnReportLine {
  return { weekStart, sleepDays: 7, workoutDays: 3, stepsDays: 1, targetsHit, streak }
}

describe('formatWeekRange', () => {
  it('writes a week inside one month as "8 to 14 Dec"', () => {
    expect(formatWeekRange('2026-12-07')).toBe('7 to 13 Dec')
    expect(formatWeekRange('2026-12-14')).toBe('14 to 20 Dec')
  })

  it('writes a week that crosses a month as two months', () => {
    // Monday 30 November to Sunday 6 December 2026.
    expect(formatWeekRange('2026-11-30')).toBe('30 Nov to 6 Dec')
  })

  it('adds the years when the week crosses a year end', () => {
    // Monday 28 December 2026 to Sunday 3 January 2027.
    expect(formatWeekRange('2026-12-28')).toBe('28 Dec 2026 to 3 Jan 2027')
  })

  it('does not shift the dates when the week ends on a leap day', () => {
    // Monday 25 February to Sunday 2 March 2008 (a leap year).
    expect(formatWeekRange('2008-02-25')).toBe('25 Feb to 2 Mar')
  })
})

describe('pastWeeksFrom', () => {
  it('writes each of the caller’s own lines as a week with its range', () => {
    expect(pastWeeksFrom([line('2026-12-07', 2, 1)])).toEqual([
      {
        weekStart: '2026-12-07',
        range: '7 to 13 Dec',
        sleepDays: 7,
        workoutDays: 3,
        stepsDays: 1,
        targetsHit: 2,
        streak: 1,
      },
    ])
  })

  it('lists the newest week first, whatever order the lines arrive in', () => {
    const weeks = pastWeeksFrom([
      line('2026-11-23', 0, 0),
      line('2026-12-07', 2, 1),
      line('2026-11-30', 1, 0),
    ])
    expect(weeks.map((week) => week.weekStart)).toEqual(['2026-12-07', '2026-11-30', '2026-11-23'])
  })

  it('shows at most 52 weeks by default', () => {
    expect(PAST_WEEKS_LIMIT).toBe(52)
    const lines = Array.from({ length: 60 }, (_, index) =>
      line(addWeeks('2026-12-14', -index), 1, 0),
    )
    const weeks = pastWeeksFrom(lines)
    expect(weeks).toHaveLength(52)
    expect(weeks[0]?.weekStart).toBe('2026-12-14')
    expect(weeks[51]?.weekStart).toBe(addWeeks('2026-12-14', -51))
  })

  it('returns nothing when there are no lines', () => {
    expect(pastWeeksFrom([])).toEqual([])
  })
})

/** Adds whole weeks to a Monday, for building a run of fake lines. */
function addWeeks(weekStart: string, weeks: number): string {
  const date = new Date(`${weekStart}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + weeks * 7)
  return date.toISOString().slice(0, 10)
}
