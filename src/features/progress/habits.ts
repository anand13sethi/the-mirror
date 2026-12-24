import { addDays, istWeekStart, type DailyCheckin } from '@/features/checkins'
import { daysIn, type DayWindow } from './ranges'
import { daysBetween } from './series'
import { TARGETS } from './summary'

export type HabitKey = 'sleep' | 'steps'

export type HabitInfo = {
  key: HabitKey
  label: string
  /** The unit after a value: "h", "K". */
  unit: string
  /** The unit in words, for a screen reader. */
  unitWords: string
  target: number
  /** "7h" or "8K": the target line's label. */
  targetLabel: string
  /** The value for a day, or null when the field was left blank. */
  read: (row: DailyCheckin) => number | null
}

export const HABITS: Record<HabitKey, HabitInfo> = {
  sleep: {
    key: 'sleep',
    label: 'Sleep',
    unit: 'h',
    unitWords: 'hours',
    target: TARGETS.sleepHours,
    targetLabel: `${TARGETS.sleepHours}h`,
    read: (row) => row.sleepHours,
  },
  steps: {
    key: 'steps',
    label: 'Steps',
    unit: 'K',
    unitWords: 'thousand steps',
    target: TARGETS.stepsK,
    targetLabel: `${TARGETS.stepsK}K`,
    read: (row) => row.stepsK,
  },
}

/** Up to this many days a bar is one day; beyond it a bar is one week, averaged. */
export const DAILY_MAX_DAYS = 35

export type Bucket = 'day' | 'week'

/** Whether the bars are days or weeks for a window. */
export function bucketFor(window: DayWindow): Bucket {
  return daysIn(window) <= DAILY_MAX_DAYS ? 'day' : 'week'
}

/** One bar: a day, or a week (Monday to Sunday, clipped to the window and to today). */
export type HabitBucket = {
  /** The first and last day it covers. */
  start: string
  end: string
  /** Days it covers that are not in the future. */
  days: number
  /** Days with a value. */
  logged: number
  /** The value for a day, the average of the logged days for a week, or null when none was logged. */
  value: number | null
  /** Whether `value` reaches the target. Null when nothing was logged: not met is not the same as not logged. */
  met: boolean | null
}

const average = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length

/**
 * The bars of a habit over a window. A day with nothing logged is not a zero: its bucket has a
 * null value and the chart draws an empty dashed outline. A week averages only the days that were
 * logged, and says how many those were. Days after `today` are not part of any bucket.
 */
export function habitBuckets(
  rows: readonly DailyCheckin[],
  habit: HabitInfo,
  window: DayWindow,
  today: string,
): HabitBucket[] {
  const last = window.to < today ? window.to : today
  if (last < window.from) return []
  const byDay = new Map(rows.map((row) => [row.day, habit.read(row)]))
  const unit = bucketFor(window)

  const buckets: HabitBucket[] = []
  let start = window.from
  while (start <= last) {
    const weekEnd = addDays(istWeekStart(start), 6)
    const end = unit === 'day' ? start : weekEnd < last ? weekEnd : last
    const values: number[] = []
    for (let day = start; day <= end; day = addDays(day, 1)) {
      const value = byDay.get(day)
      if (value !== undefined && value !== null) values.push(value)
    }
    const value = values.length === 0 ? null : average(values)
    buckets.push({
      start,
      end,
      days: daysBetween(start, end) + 1,
      logged: values.length,
      value,
      met: value === null ? null : value >= habit.target,
    })
    start = addDays(end, 1)
  }
  return buckets
}

/** A value for a label: "7.5h", "8.5K". One decimal at most. */
export function habitValue(value: number, habit: HabitInfo): string {
  return `${Math.round(value * 10) / 10}${habit.unit}`
}

/** The words for one bar, for the tooltip and the screen reader table. */
export function bucketWords(bucket: HabitBucket, habit: HabitInfo, label: string): string {
  if (bucket.value === null) return `${label}: not logged`
  const value = habitValue(bucket.value, habit)
  if (bucket.start === bucket.end) {
    return `${label}: ${value}, ${bucket.met ? 'at or above' : 'below'} the ${habit.targetLabel} target`
  }
  const days = `${bucket.logged} of ${bucket.days} ${bucket.days === 1 ? 'day' : 'days'} logged`
  return `${label}: ${value} on average (${days}), ${bucket.met ? 'at or above' : 'below'} the ${habit.targetLabel} target`
}
