import { describe, expect, it } from 'vitest'
import type { DailyCheckin } from '@/features/checkins'
import type { HistoryWeek } from './history'
import { countWeek } from './summary'
import { pastWeekMarks, workoutWeeks } from './week-grid'

const TODAY = '2026-12-16' // a Wednesday; the week began on 2026-12-14

function row(day: string, workout: boolean | null): DailyCheckin {
  return { id: `d-${day}`, day, sleepHours: 7, workout, stepsK: 8 }
}

describe('workoutWeeks', () => {
  const window = { from: '2026-11-30', to: TODAY }

  it('has one column per week the window touches, Monday first', () => {
    const weeks = workoutWeeks([], [], window, TODAY)
    expect(weeks.map((week) => week.weekStart)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14'])
    expect(weeks[0]?.days.map((day) => day.day)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ])
  })

  it('draws a yes as met, a no as not met, and a day with no check-in as not logged', () => {
    const weeks = workoutWeeks(
      [row('2026-12-07', true), row('2026-12-08', false)],
      [],
      window,
      TODAY,
    )
    const states = weeks[1]?.days.map((day) => day.state)
    expect(states?.slice(0, 3)).toEqual(['met', 'not-met', 'not-logged'])
  })

  it('counts a workout post as a workout day, once', () => {
    const weeks = workoutWeeks(
      [row('2026-12-07', true)],
      ['2026-12-07', '2026-12-09'],
      window,
      TODAY,
    )
    expect(weeks[1]?.count).toBe(2)
    expect(weeks[1]?.days[2]?.state).toBe('met')
  })

  it('agrees with the week count used by "This week so far"', () => {
    const daily = [row('2026-12-14', true), row('2026-12-15', false), row('2026-12-16', true)]
    const posts = ['2026-12-15']
    const grid = workoutWeeks(daily, posts, window, TODAY)
    const counts = countWeek({
      daily,
      workoutPostDays: posts,
      weekDays: grid[2]?.days.map((day) => day.day) ?? [],
    })
    expect(grid[2]?.count).toBe(counts.workoutDays)
    expect(grid[2]?.count).toBe(3)
  })

  it('draws the days after today as still to come', () => {
    const states = workoutWeeks([], [], window, TODAY)[2]?.days.map((day) => day.state)
    expect(states).toEqual([
      'not-logged',
      'not-logged',
      'not-logged',
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming',
    ])
  })

  it('draws the days before the window as outside it, not as missed', () => {
    const cut = workoutWeeks([], [], { from: '2026-12-02', to: TODAY }, TODAY)
    expect(cut[0]?.days.slice(0, 2).map((day) => day.state)).toEqual(['outside', 'outside'])
    expect(cut[0]?.inRange).toBe(5)
  })

  it('is all not logged for a range with no data at all', () => {
    const weeks = workoutWeeks([], [], window, TODAY)
    expect(weeks[0]?.count).toBe(0)
    expect(weeks[0]?.days.every((day) => day.state === 'not-logged')).toBe(true)
  })
})

function week(overrides: Partial<HistoryWeek>): HistoryWeek {
  return {
    weekStart: '2026-12-07',
    range: '7 to 13 Dec',
    status: 'complete',
    statusLabel: 'Complete',
    loggedDays: 7,
    missingDays: [],
    blankDays: [],
    detail: '',
    report: null,
    ...overrides,
  }
}

describe('pastWeekMarks', () => {
  it('lists the weeks oldest first', () => {
    const marks = pastWeekMarks([
      week({ weekStart: '2026-12-07' }),
      week({ weekStart: '2026-11-30' }),
    ])
    expect(marks.map((mark) => mark.weekStart)).toEqual(['2026-11-30', '2026-12-07'])
  })

  it('judges each target against the published week: sleep every night, workouts and steps on three days', () => {
    const [mark] = pastWeekMarks([
      week({
        report: { targetsHit: 2, streak: 3, sleepDays: 6, workoutDays: 3, stepsDays: 3 },
      }),
    ])
    expect(mark?.marks).toEqual({ sleep: 'not-met', workout: 'met', steps: 'met' })
    expect(mark?.streak).toBe(3)
    expect(mark?.detail).toContain('2 of 3 targets')
  })

  it('shows sleep met only when all seven nights reached it', () => {
    const [mark] = pastWeekMarks([
      week({ report: { targetsHit: 1, streak: 0, sleepDays: 7, workoutDays: 2, stepsDays: 2 } }),
    ])
    expect(mark?.marks).toEqual({ sleep: 'met', workout: 'not-met', steps: 'not-met' })
  })

  it('shows a week with no report as not logged, and the week in progress as still to come', () => {
    const marks = pastWeekMarks([
      week({ weekStart: '2026-12-14', status: 'in-progress', statusLabel: 'In progress' }),
      week({ weekStart: '2026-12-07' }),
    ])
    expect(marks[1]?.marks).toEqual({ sleep: 'upcoming', workout: 'upcoming', steps: 'upcoming' })
    expect(marks[0]?.marks).toEqual({
      sleep: 'not-logged',
      workout: 'not-logged',
      steps: 'not-logged',
    })
    expect(marks[0]?.streak).toBeNull()
  })
})
