import { describe, expect, it } from 'vitest'
import type { BodyCheckin, DailyCheckin } from '@/features/checkins'
import {
  defaultGoalEnd,
  goalEndBounds,
  goalPeriod,
  goalProblem,
  goalSentence,
  habitGoalProgress,
  isGoalKind,
  isHabitGoalKind,
  weightGoalProgress,
  weightGoalWords,
} from './goals'
import type { Goal } from './types'

const TODAY = '2026-12-16' // a Wednesday

function day(date: string, overrides: Partial<DailyCheckin> = {}): DailyCheckin {
  return { id: `d-${date}`, day: date, sleepHours: 7, workout: true, stepsK: 9, ...overrides }
}

function weekOf(
  monday: string,
  count: number,
  overrides: Partial<DailyCheckin> = {},
): DailyCheckin[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(`${monday}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + index)
    return day(date.toISOString().slice(0, 10), overrides)
  })
}

function body(weekStart: string, weightKg: number | null, isJoin = false): BodyCheckin {
  return { id: `b-${weekStart}`, weekStart, isJoin, weightKg, waistCm: null, bodyFatPct: null }
}

describe('goal kinds', () => {
  it('knows the four kinds, and that weight is not a habit', () => {
    expect(isGoalKind('weight_kg')).toBe(true)
    expect(isGoalKind('calories')).toBe(false)
    expect(isHabitGoalKind('workout_days')).toBe(true)
    expect(isHabitGoalKind('weight_kg')).toBe(false)
  })
})

describe('goal words', () => {
  it('writes each goal as a sentence', () => {
    expect(goalSentence({ kind: 'workout_days', target: 4 })).toBe('Work out on 4 days a week')
    expect(goalSentence({ kind: 'workout_days', target: 1 })).toBe('Work out on 1 day a week')
    expect(goalSentence({ kind: 'step_days', target: 5 })).toBe('Reach 8K steps on 5 days a week')
    expect(goalSentence({ kind: 'sleep_nights', target: 6 })).toBe(
      'Sleep 7 hours or more on 6 nights a week',
    )
    expect(goalSentence({ kind: 'weight_kg', target: 78.5 })).toBe('Reach 78.5 kg')
  })

  it('says through or ended', () => {
    expect(goalPeriod({ endsOn: '2027-01-31' }, TODAY)).toBe('Through 31 Jan')
    expect(goalPeriod({ endsOn: TODAY }, TODAY)).toBe('Through 16 Dec')
    expect(goalPeriod({ endsOn: '2026-12-01' }, TODAY)).toBe('Ended 1 Dec')
  })
})

describe('goalProblem', () => {
  const valid = { kind: 'workout_days' as const, target: 4, endsOn: '2027-01-10' }

  it('accepts a fine goal', () => {
    expect(goalProblem(valid, TODAY)).toBeNull()
    expect(goalProblem({ kind: 'weight_kg', target: 78.5, endsOn: '2027-01-10' }, TODAY)).toBeNull()
  })

  it('wants a number of days from 1 to 7, whole', () => {
    expect(goalProblem({ ...valid, target: 0 }, TODAY)).toMatch(/1 and 7/)
    expect(goalProblem({ ...valid, target: 8 }, TODAY)).toMatch(/1 and 7/)
    expect(goalProblem({ ...valid, target: 2.5 }, TODAY)).toMatch(/1 and 7/)
    expect(goalProblem({ ...valid, target: null }, TODAY)).toMatch(/days a week/)
  })

  it('wants a weight between 20 and 400 kg', () => {
    expect(goalProblem({ kind: 'weight_kg', target: 10, endsOn: valid.endsOn }, TODAY)).toMatch(
      /20 and 400/,
    )
    expect(goalProblem({ kind: 'weight_kg', target: 500, endsOn: valid.endsOn }, TODAY)).toMatch(
      /20 and 400/,
    )
    expect(goalProblem({ kind: 'weight_kg', target: null, endsOn: valid.endsOn }, TODAY)).toMatch(
      /kilograms/,
    )
  })

  it('wants an end date from today to a year ahead', () => {
    expect(goalProblem({ ...valid, endsOn: '2026-12-15' }, TODAY)).toMatch(/today or later/)
    expect(goalProblem({ ...valid, endsOn: TODAY }, TODAY)).toBeNull()
    expect(goalProblem({ ...valid, endsOn: '2028-01-01' }, TODAY)).toMatch(/within a year/)
    expect(goalProblem({ ...valid, endsOn: '' }, TODAY)).toMatch(/end date/)
  })

  it('has bounds and a default end that satisfy its own rules', () => {
    const { min, max } = goalEndBounds(TODAY)
    expect(min).toBe(TODAY)
    expect(max).toBe('2027-12-17')
    expect(goalProblem({ ...valid, endsOn: defaultGoalEnd(TODAY) }, TODAY)).toBeNull()
  })
})

describe('habitGoalProgress', () => {
  const goal: Goal = {
    kind: 'workout_days',
    target: 3,
    startsOn: '2026-11-30',
    endsOn: '2027-01-31',
  }

  it('counts this week so far against the target, and is not a miss while the week is open', () => {
    const progress = habitGoalProgress({
      goal,
      daily: weekOf('2026-12-14', 3),
      workoutPostDays: [],
      today: TODAY,
    })
    expect(progress.thisWeek).toMatchObject({ weekStart: '2026-12-14', count: 3, met: true })
    expect(progress.ended).toBe(false)
  })

  it('counts whole weeks since the goal began, and how many reached the target', () => {
    const daily = [
      ...weekOf('2026-11-30', 3),
      ...weekOf('2026-12-07', 2),
      ...weekOf('2026-12-14', 1),
    ]
    const progress = habitGoalProgress({ goal, daily, workoutPostDays: [], today: TODAY })
    expect(progress.finished.map((week) => [week.weekStart, week.count, week.met])).toEqual([
      ['2026-11-30', 3, true],
      ['2026-12-07', 2, false],
    ])
    expect(progress.hit).toBe(1)
  })

  it('does not judge the week the goal began in, which was already under way', () => {
    const midWeek = { ...goal, startsOn: '2026-12-02' }
    const progress = habitGoalProgress({
      goal: midWeek,
      daily: weekOf('2026-11-30', 7),
      workoutPostDays: [],
      today: TODAY,
    })
    expect(progress.finished.map((week) => week.weekStart)).toEqual(['2026-12-07'])
  })

  it('counts a workout post as a workout day', () => {
    const progress = habitGoalProgress({
      goal,
      daily: [day('2026-12-14', { workout: false })],
      workoutPostDays: ['2026-12-15'],
      today: TODAY,
    })
    expect(progress.thisWeek?.count).toBe(1)
  })

  it('counts step days and sleep nights from their own targets', () => {
    const daily = [
      day('2026-12-14', { stepsK: 8, sleepHours: 7 }),
      day('2026-12-15', { stepsK: 7.9, sleepHours: 6.5 }),
      day('2026-12-16', { stepsK: null, sleepHours: null }),
    ]
    const steps = habitGoalProgress({
      goal: { ...goal, kind: 'step_days' },
      daily,
      workoutPostDays: [],
      today: TODAY,
    })
    const sleep = habitGoalProgress({
      goal: { ...goal, kind: 'sleep_nights' },
      daily,
      workoutPostDays: [],
      today: TODAY,
    })
    expect(steps.thisWeek?.count).toBe(1)
    expect(sleep.thisWeek?.count).toBe(1)
  })

  it('says how many days are left, today included', () => {
    const progress = habitGoalProgress({
      goal: { ...goal, endsOn: '2026-12-18' },
      daily: [],
      workoutPostDays: [],
      today: TODAY,
    })
    expect(progress.daysLeft).toBe(3)
  })

  it('counts the week the goal ended in once it is over, and has no week in progress', () => {
    const ended: Goal = { ...goal, endsOn: '2026-12-10' }
    const progress = habitGoalProgress({
      goal: ended,
      daily: [...weekOf('2026-11-30', 3), ...weekOf('2026-12-07', 3)],
      workoutPostDays: [],
      today: TODAY,
    })
    expect(progress.ended).toBe(true)
    expect(progress.thisWeek).toBeNull()
    expect(progress.daysLeft).toBe(0)
    expect(progress.finished.map((week) => week.weekStart)).toEqual(['2026-11-30', '2026-12-07'])
  })

  it('has no finished weeks for a goal set today', () => {
    const progress = habitGoalProgress({
      goal: { ...goal, startsOn: TODAY },
      daily: [],
      workoutPostDays: [],
      today: TODAY,
    })
    expect(progress.finished).toEqual([])
    expect(progress.thisWeek?.count).toBe(0)
  })

  it('refuses a weight goal', () => {
    expect(() =>
      habitGoalProgress({
        goal: { ...goal, kind: 'weight_kg' },
        daily: [],
        workoutPostDays: [],
        today: TODAY,
      }),
    ).toThrow()
  })
})

describe('weightGoalProgress', () => {
  it('says which side of the target the latest weight is on, in neutral words', () => {
    const rows = [body('2026-11-16', 84, true), body('2026-12-07', 82), body('2026-12-14', 80.7)]
    const progress = weightGoalProgress(rows, { target: 78 })
    expect(progress).toMatchObject({ start: 84, latest: 80.7, away: 2.7, side: 'above' })
    expect(weightGoalWords(progress)).toBe('2.7 kg above your target')
    expect(progress.fraction).toBeCloseTo((80.7 - 84) / (78 - 84))
  })

  it('works for a target above the start too', () => {
    const progress = weightGoalProgress([body('2026-11-16', 60, true), body('2026-12-14', 62)], {
      target: 65,
    })
    expect(progress.side).toBe('below')
    expect(weightGoalWords(progress)).toBe('3.0 kg below your target')
    expect(progress.fraction).toBeCloseTo(0.4)
  })

  it('caps the share at the whole way and does not go negative', () => {
    expect(
      weightGoalProgress([body('2026-11-16', 84, true), body('2026-12-14', 77)], { target: 78 })
        .fraction,
    ).toBe(1)
    expect(
      weightGoalProgress([body('2026-11-16', 84, true), body('2026-12-14', 86)], { target: 78 })
        .fraction,
    ).toBe(0)
  })

  it('says "At your target" when it is', () => {
    const progress = weightGoalProgress([body('2026-11-16', 80, true), body('2026-12-14', 78)], {
      target: 78,
    })
    expect(weightGoalWords(progress)).toBe('At your target')
  })

  it('has no number to give without a weight, and no share from one weight', () => {
    const none = weightGoalProgress([], { target: 78 })
    expect(none).toMatchObject({ latest: null, away: null, side: null, fraction: null })
    expect(weightGoalWords(none)).toMatch(/Log your weight/)
    const one = weightGoalProgress([body('2026-12-14', 80)], { target: 78 })
    expect(one.latest).toBe(80)
    expect(one.fraction).toBeNull()
  })

  it('ignores weeks where weight was left blank', () => {
    const progress = weightGoalProgress([body('2026-12-07', 81), body('2026-12-14', null)], {
      target: 78,
    })
    expect(progress.latest).toBe(81)
  })
})
