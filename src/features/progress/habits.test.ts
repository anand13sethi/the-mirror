import { describe, expect, it } from 'vitest'
import type { DailyCheckin } from '@/features/checkins'
import { bucketFor, bucketWords, DAILY_MAX_DAYS, habitBuckets, habitValue, HABITS } from './habits'

const TODAY = '2026-12-14' // a Monday

function row(day: string, sleepHours: number | null, stepsK: number | null = null): DailyCheckin {
  return { id: `d-${day}`, day, sleepHours, workout: null, stepsK }
}

describe('bucketFor', () => {
  it('is a day for a short window and a week for a long one', () => {
    expect(bucketFor({ from: '2026-11-15', to: TODAY })).toBe('day')
    expect(DAILY_MAX_DAYS).toBe(35)
    expect(bucketFor({ from: '2026-11-09', to: TODAY })).toBe('week')
  })
})

describe('habitBuckets: daily bars', () => {
  const window = { from: '2026-12-08', to: TODAY }

  it('makes one bucket a day up to today, and none after it', () => {
    const buckets = habitBuckets([], HABITS.sleep, { from: '2026-12-12', to: '2026-12-20' }, TODAY)
    expect(buckets.map((bucket) => bucket.start)).toEqual([
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
    ])
  })

  it('keeps the value of the day and whether it reaches the target', () => {
    const buckets = habitBuckets(
      [row('2026-12-12', 7), row('2026-12-13', 6.5)],
      HABITS.sleep,
      window,
      TODAY,
    )
    const byDay = new Map(buckets.map((bucket) => [bucket.start, bucket]))
    expect(byDay.get('2026-12-12')).toMatchObject({ value: 7, met: true, logged: 1 })
    expect(byDay.get('2026-12-13')).toMatchObject({ value: 6.5, met: false })
  })

  it('leaves a day with nothing logged as null: not logged is not zero, and not "not met"', () => {
    const buckets = habitBuckets([row('2026-12-12', 7)], HABITS.sleep, window, TODAY)
    const missing = buckets.find((bucket) => bucket.start === '2026-12-10')
    expect(missing).toMatchObject({ value: null, met: null, logged: 0 })
  })

  it('treats a blank field in a saved day as not logged too', () => {
    const buckets = habitBuckets([row('2026-12-12', null, 9)], HABITS.sleep, window, TODAY)
    expect(buckets.find((bucket) => bucket.start === '2026-12-12')?.value).toBeNull()
    const steps = habitBuckets([row('2026-12-12', null, 9)], HABITS.steps, window, TODAY)
    expect(steps.find((bucket) => bucket.start === '2026-12-12')?.value).toBe(9)
  })

  it('keeps a real zero as a value', () => {
    const steps = habitBuckets([row('2026-12-12', null, 0)], HABITS.steps, window, TODAY)
    expect(steps.find((bucket) => bucket.start === '2026-12-12')).toMatchObject({
      value: 0,
      met: false,
    })
  })

  it('has no buckets for a window that ends before it starts', () => {
    expect(habitBuckets([], HABITS.sleep, { from: '2026-12-20', to: '2026-12-25' }, TODAY)).toEqual(
      [],
    )
  })
})

describe('habitBuckets: weekly averages', () => {
  const window = { from: '2026-09-14', to: TODAY } // 13 weeks, a Monday to a Monday

  it('starts each bucket on a Monday and averages only the days that were logged', () => {
    const rows = [row('2026-12-07', 8), row('2026-12-08', 6), row('2026-12-10', 7)]
    const buckets = habitBuckets(rows, HABITS.sleep, window, TODAY)
    const week = buckets.find((bucket) => bucket.start === '2026-12-07')
    expect(week).toMatchObject({ end: '2026-12-13', days: 7, logged: 3, value: 7, met: true })
  })

  it('does not count unlogged days as zeros in the average', () => {
    const buckets = habitBuckets([row('2026-12-07', 8)], HABITS.sleep, window, TODAY)
    expect(buckets.find((bucket) => bucket.start === '2026-12-07')?.value).toBe(8)
  })

  it('leaves a week with nothing logged as null', () => {
    const buckets = habitBuckets([row('2026-12-07', 8)], HABITS.sleep, window, TODAY)
    expect(buckets.find((bucket) => bucket.start === '2026-11-30')).toMatchObject({
      value: null,
      met: null,
    })
  })

  it('cuts the first week at the start of the window and the last at today', () => {
    const cut = { from: '2026-09-16', to: '2026-12-16' }
    const buckets = habitBuckets([], HABITS.sleep, cut, TODAY)
    expect(buckets[0]).toMatchObject({ start: '2026-09-16', end: '2026-09-20', days: 5 })
    expect(buckets[buckets.length - 1]).toMatchObject({
      start: '2026-12-14',
      end: '2026-12-14',
      days: 1,
    })
  })

  it('covers every day of the window exactly once', () => {
    const buckets = habitBuckets([], HABITS.steps, window, TODAY)
    expect(buckets.reduce((sum, bucket) => sum + bucket.days, 0)).toBe(92)
    for (let index = 1; index < buckets.length; index += 1) {
      expect((buckets[index]?.start ?? '') > (buckets[index - 1]?.end ?? '')).toBe(true)
    }
  })

  it('is all not logged for a range with no data at all', () => {
    const buckets = habitBuckets([], HABITS.sleep, window, TODAY)
    expect(buckets.length).toBeGreaterThan(10)
    expect(buckets.every((bucket) => bucket.value === null && bucket.met === null)).toBe(true)
  })

  it('judges a week by its average against the target', () => {
    const rows = [row('2026-12-07', 6), row('2026-12-08', 6.5)]
    const week = habitBuckets(rows, HABITS.sleep, window, TODAY).find(
      (bucket) => bucket.start === '2026-12-07',
    )
    expect(week).toMatchObject({ value: 6.25, met: false })
  })
})

describe('words for a bar', () => {
  it('writes values with one decimal at most, and the unit', () => {
    expect(habitValue(7.456, HABITS.sleep)).toBe('7.5h')
    expect(habitValue(8, HABITS.steps)).toBe('8K')
  })

  it('says "not logged" for an empty bucket, never a number', () => {
    const [bucket] = habitBuckets([], HABITS.sleep, { from: TODAY, to: TODAY }, TODAY)
    expect(bucket && bucketWords(bucket, HABITS.sleep, 'Mon 14 Dec')).toBe('Mon 14 Dec: not logged')
  })

  it('says whether a day reaches the target, and how many days a week average rests on', () => {
    const rows = [row('2026-12-07', 8), row('2026-12-08', 6)]
    const buckets = habitBuckets(
      rows,
      HABITS.sleep,
      { from: '2026-12-07', to: '2026-12-07' },
      TODAY,
    )
    expect(buckets[0] && bucketWords(buckets[0], HABITS.sleep, '7 Dec')).toBe(
      '7 Dec: 8h, at or above the 7h target',
    )
    const week = habitBuckets(rows, HABITS.sleep, { from: '2026-09-14', to: TODAY }, TODAY).find(
      (bucket) => bucket.start === '2026-12-07',
    )
    expect(week && bucketWords(week, HABITS.sleep, '7 to 13 Dec')).toBe(
      '7 to 13 Dec: 7h on average (2 of 7 days logged), at or above the 7h target',
    )
  })
})
