import { addDays } from '@/features/checkins'
import { HISTORY_DAYS } from './history'

export type RangeKey = '1M' | '3M' | '6M' | '1Y' | 'All'

export type RangeInfo = {
  key: RangeKey
  /** The button text. */
  label: string
  /** How it reads in a sentence: "the last 3 months". */
  words: string
  /** How many days back it reaches, today included. `All` is as far as the history goes. */
  days: number
}

const THREE_MONTHS: RangeInfo = { key: '3M', label: '3M', words: 'the last 3 months', days: 91 }

export const RANGES: readonly RangeInfo[] = [
  { key: '1M', label: '1M', words: 'the last month', days: 30 },
  THREE_MONTHS,
  { key: '6M', label: '6M', words: 'the last 6 months', days: 182 },
  { key: '1Y', label: '1Y', words: 'the last year', days: 365 },
  { key: 'All', label: 'All', words: 'everything kept', days: HISTORY_DAYS + 1 },
]

export const DEFAULT_RANGE: RangeKey = '3M'

/** A stored or typed value as a range, or the default for anything else. */
export function parseRange(value: unknown): RangeKey {
  return RANGES.find((range) => range.key === value)?.key ?? DEFAULT_RANGE
}

export function rangeInfo(key: RangeKey): RangeInfo {
  return RANGES.find((range) => range.key === key) ?? THREE_MONTHS
}

/** The smallest span a chart's horizontal axis covers, so two entries are never glued together. */
export const MIN_DOMAIN_DAYS = 14

/** A first and last IST day, inclusive. */
export type DayWindow = { from: string; to: string }

/** The days from `from` to `to`, inclusive. */
export function daysIn({ from, to }: DayWindow): number {
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  )
}

/**
 * The days a range looks at, ending today. Nothing is shown before the first day anything was
 * logged (`earliest`): the weeks before it were not missed, they had not started, so the chart
 * does not spend its width on them. A window is never shorter than two weeks.
 */
export function rangeWindow(key: RangeKey, today: string, earliest: string | null): DayWindow {
  const days = rangeInfo(key).days
  let from = addDays(today, -(days - 1))
  if (earliest !== null && earliest > from) from = earliest
  const shortest = addDays(today, -(MIN_DOMAIN_DAYS - 1))
  if (from > shortest) from = shortest
  return { from, to: today }
}

/** The first day in a list of `YYYY-MM-DD` days, or null for an empty one. */
export function earliestDay(days: readonly string[]): string | null {
  return days.reduce<string | null>(
    (first, day) => (first === null || day < first ? day : first),
    null,
  )
}
