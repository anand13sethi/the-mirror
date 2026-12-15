import { describe, expect, it } from 'vitest'
import type { BodyCheckin, DailyCheckin } from '@/features/checkins'
import {
  countWeek,
  formatShortDay,
  joinBaseline,
  latestWeekly,
  measure,
  weeklyFor,
} from './summary'

// A fixed IST week (Monday 14 to Sunday 20 December 2026). Fake data only.
const [MON, TUE, WED, THU] = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'] as const
const WEEK = [MON, TUE, WED, THU, '2026-12-18', '2026-12-19', '2026-12-20']

function day(overrides: Partial<DailyCheckin> & Pick<DailyCheckin, 'day'>): DailyCheckin {
  return {
    id: `daily-${overrides.day}`,
    sleepHours: null,
    workout: null,
    stepsK: null,
    ...overrides,
  }
}

function body(overrides: Partial<BodyCheckin> & Pick<BodyCheckin, 'weekStart'>): BodyCheckin {
  return {
    id: `body-${overrides.weekStart}-${String(overrides.isJoin)}`,
    isJoin: false,
    weightKg: null,
    waistCm: null,
    bodyFatPct: null,
    ...overrides,
  }
}

describe('countWeek: sleep', () => {
  it('counts 7 hours or more as a day met', () => {
    const counts = countWeek({
      daily: [day({ day: MON, sleepHours: 7 })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.sleepDays).toBe(1)
  })

  it('counts 6.9 hours as a miss', () => {
    const counts = countWeek({
      daily: [day({ day: MON, sleepHours: 6.9 })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.sleepDays).toBe(0)
  })

  it('counts a blank sleep as a miss', () => {
    const counts = countWeek({
      daily: [day({ day: MON, sleepHours: null })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.sleepDays).toBe(0)
    expect(counts.loggedDays).toBe(1)
  })
})

describe('countWeek: workout', () => {
  it('counts a workout answer of yes', () => {
    const counts = countWeek({
      daily: [day({ day: TUE, workout: true }), day({ day: WED, workout: false })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.workoutDays).toBe(1)
  })

  it('counts a workout post as a yes for its day, once even if the check-in says yes too', () => {
    const counts = countWeek({
      daily: [day({ day: TUE, workout: true })],
      workoutPostDays: [TUE, THU],
      weekDays: WEEK,
    })
    expect(counts.workoutDays).toBe(2)
  })

  it('does not count a blank workout answer', () => {
    const counts = countWeek({
      daily: [day({ day: MON, workout: null })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.workoutDays).toBe(0)
  })
})

describe('countWeek: steps', () => {
  it('counts 8 thousand as a day met', () => {
    const counts = countWeek({
      daily: [day({ day: MON, stepsK: 8 })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.stepsDays).toBe(1)
  })

  it('counts 7.9 thousand as a miss', () => {
    const counts = countWeek({
      daily: [day({ day: MON, stepsK: 7.9 })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.stepsDays).toBe(0)
  })

  it('counts blank steps as a miss', () => {
    const counts = countWeek({
      daily: [day({ day: MON, stepsK: null })],
      workoutPostDays: [],
      weekDays: WEEK,
    })
    expect(counts.stepsDays).toBe(0)
  })
})

describe('countWeek: the week', () => {
  it('ignores rows and workout posts outside the week', () => {
    const counts = countWeek({
      daily: [
        day({ day: '2026-12-13', sleepHours: 8, workout: true, stepsK: 9 }),
        day({ day: '2026-12-21', sleepHours: 8, workout: true, stepsK: 9 }),
      ],
      workoutPostDays: ['2026-12-13', '2026-12-21'],
      weekDays: WEEK,
    })
    expect(counts).toEqual({ loggedDays: 0, sleepDays: 0, workoutDays: 0, stepsDays: 0 })
  })
})

describe('body helpers', () => {
  const rows = [
    body({ weekStart: '2026-12-07', weightKg: 81 }),
    body({ weekStart: '2026-12-14', weightKg: 80.2 }),
    body({ weekStart: '2026-11-30', isJoin: true, weightKg: 84 }),
  ]

  it('takes the newest weekly entry and ignores the baseline', () => {
    expect(latestWeekly(rows)?.weekStart).toBe('2026-12-14')
    expect(latestWeekly([])).toBeUndefined()
  })

  it('finds the baseline and this week’s entry', () => {
    expect(joinBaseline(rows)?.weightKg).toBe(84)
    expect(weeklyFor(rows, '2026-12-14')?.weightKg).toBe(80.2)
    expect(weeklyFor(rows, '2026-12-21')).toBeUndefined()
  })

  it('writes a blank measurement as "not logged", never as zero', () => {
    expect(measure(null, 'cm')).toBe('not logged')
    expect(measure(0, 'cm')).toBe('0 cm')
    expect(measure(80.2, 'kg')).toBe('80.2 kg')
  })

  it('formats a day in short form without shifting it', () => {
    expect(formatShortDay('2026-12-14')).toBe('14 Dec')
  })
})
