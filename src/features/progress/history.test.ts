import { describe, expect, it } from 'vitest'
import type { DailyCheckin } from '@/features/checkins'
import {
  checkinHistory,
  formatHistoryDay,
  historyWindow,
  sleepLabel,
  stepsHistoryLabel,
  workoutHistoryLabel,
} from './history'

// Fake days only. 2026-12-15 is a Tuesday.
const TODAY = '2026-12-15'

function row(overrides: Partial<DailyCheckin> & Pick<DailyCheckin, 'day'>): DailyCheckin {
  return {
    id: `daily-${overrides.day}`,
    sleepHours: null,
    workout: null,
    stepsK: null,
    ...overrides,
  }
}

describe('historyWindow', () => {
  it('runs from 365 days before today to today, both inclusive', () => {
    expect(historyWindow(TODAY)).toEqual({ from: '2025-12-15', to: '2026-12-15' })
  })

  it('counts calendar days across a leap day', () => {
    // 29 February 2028 falls inside the window, so 365 days back is 2 March 2027, not 1 March.
    expect(historyWindow('2028-03-01')).toEqual({ from: '2027-03-02', to: '2028-03-01' })
  })
})

describe('formatHistoryDay', () => {
  it('writes the weekday, day and short month, as in "Tue 15 Dec"', () => {
    expect(formatHistoryDay('2026-12-15')).toBe('Tue 15 Dec')
    expect(formatHistoryDay('2026-12-07')).toBe('Mon 7 Dec')
  })

  it('does not shift the day across a month or year boundary', () => {
    expect(formatHistoryDay('2027-01-01')).toBe('Fri 1 Jan')
    expect(formatHistoryDay('2026-12-31')).toBe('Thu 31 Dec')
  })
})

describe('sleepLabel', () => {
  it('writes whole and fractional hours', () => {
    expect(sleepLabel(7)).toBe('7 hours')
    expect(sleepLabel(7.5)).toBe('7.5 hours')
    expect(sleepLabel(1)).toBe('1 hour')
  })

  it('writes a blank as "Sleep not logged", never as zero', () => {
    expect(sleepLabel(null)).toBe('Sleep not logged')
    expect(sleepLabel(0)).toBe('0 hours')
  })
})

describe('workoutHistoryLabel', () => {
  it('writes yes, no, or not logged for a blank', () => {
    expect(workoutHistoryLabel(true)).toBe('Yes')
    expect(workoutHistoryLabel(false)).toBe('No')
    expect(workoutHistoryLabel(null)).toBe('Not logged')
  })
})

describe('stepsHistoryLabel', () => {
  it('writes thousands with a k, and keeps a decimal', () => {
    expect(stepsHistoryLabel(8)).toBe('8k')
    expect(stepsHistoryLabel(8.5)).toBe('8.5k')
    expect(stepsHistoryLabel(0)).toBe('0k')
    expect(stepsHistoryLabel(null)).toBe('Not logged')
  })
})

describe('checkinHistory', () => {
  it('maps each row to its words', () => {
    expect(
      checkinHistory([row({ day: '2026-12-14', sleepHours: 7, workout: true, stepsK: 8 })], TODAY),
    ).toEqual([
      {
        day: '2026-12-14',
        date: 'Mon 14 Dec',
        sleep: '7 hours',
        workout: 'Yes',
        steps: '8k',
      },
    ])
  })

  it('lists the newest day first', () => {
    const rows = checkinHistory(
      [row({ day: '2026-12-01' }), row({ day: '2026-12-15' }), row({ day: '2026-12-08' })],
      TODAY,
    )
    expect(rows.map((item) => item.day)).toEqual(['2026-12-15', '2026-12-08', '2026-12-01'])
  })

  it('keeps the day exactly 365 days back and drops the day before it', () => {
    const rows = checkinHistory(
      [row({ day: '2025-12-14' }), row({ day: '2025-12-15' }), row({ day: TODAY })],
      TODAY,
    )
    expect(rows.map((item) => item.day)).toEqual([TODAY, '2025-12-15'])
  })

  it('drops any day after today', () => {
    const rows = checkinHistory([row({ day: '2026-12-16' }), row({ day: TODAY })], TODAY)
    expect(rows.map((item) => item.day)).toEqual([TODAY])
  })

  it('returns no rows when there are none', () => {
    expect(checkinHistory([], TODAY)).toEqual([])
  })

  it('does not change the rows it is given', () => {
    const input = [row({ day: '2026-12-01' }), row({ day: '2026-12-15' })]
    checkinHistory(input, TODAY)
    expect(input.map((item) => item.day)).toEqual(['2026-12-01', '2026-12-15'])
  })
})
