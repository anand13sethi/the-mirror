import { describe, expect, it } from 'vitest'
import { formatWeekRange, ownPastWeeks, PAST_WEEKS_LIMIT } from './past-weeks'
import type { LatestReport, ReportMember } from '../types'

// Fake people and numbers only.
const ME = 'u-me'
const OTHER = 'u-other'

function member(
  userId: string,
  targetsHit: number,
  streak: number,
  displayName = 'Me',
): ReportMember {
  return {
    userId,
    displayName,
    sleepDays: 7,
    workoutDays: 3,
    stepsDays: 3,
    targetsHit,
    score: 100,
    streak,
  }
}

function report(weekStart: string, members: ReportMember[]): LatestReport {
  return { weekStart, publishedAt: `${weekStart}T17:30:00Z`, members }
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

describe('ownPastWeeks', () => {
  it('keeps only the signed-in member’s own line for each week', () => {
    const weeks = ownPastWeeks(
      [report('2026-12-07', [member(OTHER, 3, 5, 'Other'), member(ME, 2, 1)])],
      ME,
    )
    expect(weeks).toEqual([
      { weekStart: '2026-12-07', range: '7 to 13 Dec', targetsHit: 2, streak: 1 },
    ])
  })

  it('skips a week in which the member has no line', () => {
    const weeks = ownPastWeeks(
      [
        report('2026-12-07', [member(OTHER, 3, 5, 'Other')]),
        report('2026-11-30', [member(ME, 1, 0)]),
      ],
      ME,
    )
    expect(weeks.map((week) => week.weekStart)).toEqual(['2026-11-30'])
  })

  it('lists the newest week first, whatever order the reports arrive in', () => {
    const weeks = ownPastWeeks(
      [
        report('2026-11-23', [member(ME, 0, 0)]),
        report('2026-12-07', [member(ME, 2, 1)]),
        report('2026-11-30', [member(ME, 1, 0)]),
      ],
      ME,
    )
    expect(weeks.map((week) => week.weekStart)).toEqual(['2026-12-07', '2026-11-30', '2026-11-23'])
  })

  it('shows at most 52 weeks by default', () => {
    expect(PAST_WEEKS_LIMIT).toBe(52)
    const reports = Array.from({ length: 60 }, (_, index) => {
      const weekStart = addWeeks('2026-12-14', -index)
      return report(weekStart, [member(ME, 1, 0)])
    })
    const weeks = ownPastWeeks(reports, ME)
    expect(weeks).toHaveLength(52)
    expect(weeks[0]?.weekStart).toBe('2026-12-14')
    expect(weeks[51]?.weekStart).toBe(addWeeks('2026-12-14', -51))
  })

  it('never returns another member’s numbers or name', () => {
    const weeks = ownPastWeeks(
      [report('2026-12-07', [member(OTHER, 3, 5, 'Other'), member(ME, 2, 1)])],
      ME,
    )
    const text = JSON.stringify(weeks)
    expect(text).not.toContain('Other')
    expect(text).not.toContain('u-other')
    expect(weeks[0]).not.toHaveProperty('displayName')
  })

  it('returns nothing when there are no reports', () => {
    expect(ownPastWeeks([], ME)).toEqual([])
  })
})

/** Adds whole weeks to a Monday, for building a run of fake reports. */
function addWeeks(weekStart: string, weeks: number): string {
  const date = new Date(`${weekStart}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + weeks * 7)
  return date.toISOString().slice(0, 10)
}
