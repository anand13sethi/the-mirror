import { describe, expect, it } from 'vitest'
import type { DailyCheckin } from '@/features/checkins'
import {
  checkinHistory,
  formatHistoryDay,
  historyWeeks,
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

describe('historyWeeks', () => {
  // Today is Tuesday 15 Dec 2026. The current week is Monday 14 to Sunday 20 December.
  const full = (weekStart: string): DailyCheckin[] =>
    Array.from({ length: 7 }, (_, index) => {
      const date = new Date(`${weekStart}T00:00:00Z`)
      date.setUTCDate(date.getUTCDate() + index)
      return row({ day: date.toISOString().slice(0, 10), sleepHours: 7, workout: true, stepsK: 8 })
    })

  it('calls the current week In progress, and never counts today as missing', () => {
    const [current] = historyWeeks({
      rows: [row({ day: '2026-12-14', sleepHours: 7, workout: true, stepsK: 8 })],
      today: TODAY,
    })
    expect(current).toMatchObject({
      weekStart: '2026-12-14',
      range: '14 to 20 Dec',
      status: 'in-progress',
      statusLabel: 'In progress',
      loggedDays: 1,
      missingDays: [],
    })
    expect(current?.detail).toBe('Every day so far is logged. Today is not logged yet.')
  })

  it('names the days not logged earlier in the current week', () => {
    const [current] = historyWeeks({
      rows: [
        row({ day: '2026-12-14', sleepHours: 7, workout: true, stepsK: 8 }),
        row({ day: '2026-12-16', sleepHours: 7, workout: true, stepsK: 8 }),
      ],
      today: '2026-12-17',
    })
    // Thursday is today. Monday and Wednesday are saved, Tuesday is not.
    expect(current?.missingDays).toEqual(['Tue'])
    expect(current?.detail).toBe('1 day not logged: Tue. Today is not logged yet.')
  })

  it('says so when nothing is logged yet this week', () => {
    const [current] = historyWeeks({ rows: [], today: TODAY })
    expect(current?.detail).toBe('Nothing logged yet this week.')
  })

  it('marks a past week with every day saved as Complete', () => {
    const weeks = historyWeeks({ rows: [...full('2026-12-07'), row({ day: TODAY })], today: TODAY })
    expect(weeks[1]).toMatchObject({
      weekStart: '2026-12-07',
      status: 'complete',
      statusLabel: 'Complete',
      missingDays: [],
      detail: 'All 7 days logged.',
    })
  })

  it('marks a past week with gaps as Incomplete and names each missing day', () => {
    const rows = full('2026-12-07').filter((r) => r.day !== '2026-12-08' && r.day !== '2026-12-13')
    const weeks = historyWeeks({ rows: [...rows, row({ day: TODAY })], today: TODAY })
    expect(weeks[1]).toMatchObject({
      status: 'incomplete',
      statusLabel: 'Incomplete',
      loggedDays: 5,
      missingDays: ['Tue', 'Sun'],
      detail: '2 days not logged: Tue, Sun.',
    })
  })

  it('uses the singular for one missing day', () => {
    const rows = full('2026-12-07').filter((r) => r.day !== '2026-12-10')
    const weeks = historyWeeks({ rows: [...rows, row({ day: TODAY })], today: TODAY })
    expect(weeks[1]?.detail).toBe('1 day not logged: Thu.')
  })

  it('lists blank fields without calling the week incomplete', () => {
    const rows = full('2026-12-07').map((r) =>
      r.day === '2026-12-11' ? { ...r, sleepHours: null } : r,
    )
    const weeks = historyWeeks({ rows: [...rows, row({ day: TODAY })], today: TODAY })
    expect(weeks[1]?.status).toBe('complete')
    expect(weeks[1]?.blankDays).toEqual(['Fri'])
    expect(weeks[1]?.detail).toBe('All 7 days logged. 1 day has a blank field: Fri.')
  })

  it('does not call the days before the first check-in missing', () => {
    // First saved day is Thursday 3 December; the rest of that week is saved.
    const rows = full('2026-12-03').filter((r) => r.day >= '2026-12-03' && r.day <= '2026-12-06')
    const weeks = historyWeeks({
      rows: [...rows, ...full('2026-12-07'), row({ day: TODAY })],
      today: TODAY,
    })
    const started = weeks.find((week) => week.weekStart === '2026-11-30')
    expect(started).toMatchObject({ status: 'complete', missingDays: [] })
    expect(started?.detail).toBe('Every day since you started is logged.')
    // And there are no weeks before the one the person started in.
    expect(weeks[weeks.length - 1]?.weekStart).toBe('2026-11-30')
  })

  it('shows at most eight weeks, newest first', () => {
    // A first check-in months ago: the list still stops at eight weeks.
    const old = [row({ day: '2026-01-05' })]
    const weeks = historyWeeks({ rows: old, today: TODAY })
    expect(weeks).toHaveLength(8)
    expect(weeks.map((w) => w.weekStart)).toEqual([
      '2026-12-14',
      '2026-12-07',
      '2026-11-30',
      '2026-11-23',
      '2026-11-16',
      '2026-11-09',
      '2026-11-02',
      '2026-10-26',
    ])
  })

  it('sits the published targets and streak on the week they belong to, own numbers only', () => {
    const weeks = historyWeeks({
      rows: [...full('2026-12-07'), row({ day: TODAY })],
      today: TODAY,
      reports: [
        {
          weekStart: '2026-12-07',
          range: '7 to 13 Dec',
          sleepDays: 7,
          workoutDays: 3,
          stepsDays: 1,
          targetsHit: 2,
          streak: 3,
        },
      ],
    })
    expect(weeks[0]?.report).toBeNull()
    expect(weeks[1]?.report).toEqual({
      targetsHit: 2,
      streak: 3,
      sleepDays: 7,
      workoutDays: 3,
      stepsDays: 1,
    })
  })

  it('keeps the current week when there is no data at all', () => {
    expect(historyWeeks({ rows: [], today: TODAY })).toHaveLength(1)
  })
})
