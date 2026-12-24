import { addDays, type BodyCheckin } from '@/features/checkins'
import type { DayWindow } from './ranges'
import type { Entry, SeriesPoint } from './series'
import { formatShortDay, NOT_LOGGED } from './summary'

export type TrendMetric = 'weight' | 'waist' | 'bodyFat'

export type TrendMetricInfo = {
  key: TrendMetric
  label: string
  /** How a value reads next to its number: "kg", "cm", "%". */
  unit: string
  /** The words for a change in this measure: "kg", "cm", "percentage points". */
  changeUnit: string
  /**
   * The smallest span the chart's vertical axis covers. A 0.2 kg wobble must not fill the whole
   * chart and look like a big move: the trend stays calm.
   */
  minSpan: number
  read: (row: BodyCheckin) => number | null
}

export const TREND_METRICS: readonly TrendMetricInfo[] = [
  {
    key: 'weight',
    label: 'Weight',
    unit: 'kg',
    changeUnit: 'kg',
    minSpan: 2,
    read: (row) => row.weightKg,
  },
  {
    key: 'waist',
    label: 'Waist',
    unit: 'cm',
    changeUnit: 'cm',
    minSpan: 3,
    read: (row) => row.waistCm,
  },
  {
    key: 'bodyFat',
    label: 'Body fat',
    unit: '%',
    changeUnit: 'percentage points',
    minSpan: 1.5,
    read: (row) => row.bodyFatPct,
  },
]

/** What a change is measured against. */
export type ChangeSince =
  { kind: 'last-week' } | { kind: 'week-of'; weekStart: string } | { kind: 'start' }

export type Change = {
  /** Later value minus earlier value, rounded to one decimal. Never negative zero. */
  delta: number
  since: ChangeSince
}

const round1 = (value: number): number => {
  const rounded = Math.round(value * 10) / 10
  return rounded === 0 ? 0 : rounded // turns -0 into 0
}

/**
 * Every entry of one body measure, oldest first: the weekly entries, and the baseline as the
 * starting point (unless that same week has its own weekly value). A blank is not an entry.
 */
export function bodySeries(rows: readonly BodyCheckin[], key: TrendMetric): SeriesPoint[] {
  const metric = metricInfo(key)
  const weekly = new Map<string, number>()
  for (const row of rows) {
    const value = metric.read(row)
    if (!row.isJoin && value !== null) weekly.set(row.weekStart, value)
  }
  const series: SeriesPoint[] = [...weekly].map(([day, value]) => ({ day, value }))
  const baseline = rows.find((row) => row.isJoin)
  const baselineValue = baseline ? metric.read(baseline) : null
  if (baseline && baselineValue !== null && !weekly.has(baseline.weekStart)) {
    series.push({ day: baseline.weekStart, value: baselineValue, isBaseline: true })
  }
  return series.sort((a, b) => a.day.localeCompare(b.day))
}

export function metricInfo(key: TrendMetric): TrendMetricInfo {
  const metric = TREND_METRICS.find((item) => item.key === key) ?? TREND_METRICS[0]
  if (metric === undefined) throw new Error('No trend metrics.')
  return metric
}

function sinceEntry(first: SeriesPoint, latest: SeriesPoint): ChangeSince {
  if (first.isBaseline === true) return { kind: 'start' }
  if (first.day === addDays(latest.day, -7)) return { kind: 'last-week' }
  return { kind: 'week-of', weekStart: first.day }
}

/** One measure over the days a range looks at. */
export type BodyRange = {
  metric: TrendMetricInfo
  /** The whole series, so an entry can be compared with the one before the range. */
  all: SeriesPoint[]
  /** The entries inside the window. */
  inWindow: SeriesPoint[]
  /** The newest entry in the window. */
  latest: SeriesPoint | null
  /** The newest entry against the oldest one in the window. Needs two entries. */
  change: Change | null
  /** Weeks between the first and the last entry in the window with no entry. */
  notLoggedWeeks: number
}

/**
 * What the page says above a chart: the latest value and the change over the selected range, from
 * the caller's own entries. The change runs from the first entry in the window to the last, so
 * "3M" answers "what happened over three months"; the baseline reads "since you started".
 */
export function bodyRange(
  rows: readonly BodyCheckin[],
  key: TrendMetric,
  window: DayWindow,
): BodyRange {
  const all = bodySeries(rows, key)
  const inWindow = all.filter((entry) => entry.day >= window.from && entry.day <= window.to)
  const first = inWindow[0]
  const latest = inWindow[inWindow.length - 1] ?? null
  let change: Change | null = null
  if (first && latest && first !== latest) {
    change = {
      delta: round1(latest.value - first.value),
      since: sinceEntry(first, latest),
    }
  }
  let notLoggedWeeks = 0
  if (first && latest) {
    const weeks = Math.round((Date.parse(latest.day) - Date.parse(first.day)) / (7 * 86_400_000))
    notLoggedWeeks = Math.max(0, weeks + 1 - inWindow.length)
  }
  return { metric: metricInfo(key), all, inWindow, latest, change, notLoggedWeeks }
}

function sinceWords(since: ChangeSince): string {
  switch (since.kind) {
    case 'last-week':
      return 'than last week'
    case 'week-of':
      return `than the week of ${formatShortDay(since.weekStart)}`
    case 'start':
      return 'since you started'
  }
}

/**
 * A change in plain, neutral words: "0.2 kg lower than last week", "1.7 kg higher since you
 * started". Lower or higher, never good or bad.
 */
export function describeChange(change: Change | null, metric: TrendMetricInfo): string {
  if (change === null) return NOT_LOGGED
  if (change.delta === 0) {
    if (change.since.kind === 'start') return 'Same as when you started'
    if (change.since.kind === 'last-week') return 'Same as last week'
    return `Same as the week of ${formatShortDay(change.since.weekStart)}`
  }
  const amount = `${Math.abs(change.delta).toFixed(1)} ${metric.changeUnit}`
  return `${amount} ${change.delta < 0 ? 'lower' : 'higher'} ${sinceWords(change.since)}`
}

/** A value with its unit ("80.7 kg"), for the chart's labels and its text alternative. */
export function formatValue(value: number | null, metric: TrendMetricInfo): string {
  return value === null ? NOT_LOGGED : `${value} ${metric.unit}`
}

/**
 * How an entry compares with the one before it, in neutral words, and how many weeks were not
 * logged in between: "0.3 kg lower than last week", "First entry".
 */
export function pointChange(point: Entry, metric: TrendMetricInfo): string {
  if (point.delta === null || point.previousDay === null) return 'First entry'
  const since: ChangeSince =
    point.day === addDays(point.previousDay, 7)
      ? { kind: 'last-week' }
      : { kind: 'week-of', weekStart: point.previousDay }
  const words = describeChange({ delta: point.delta, since }, metric)
  if (point.weeksMissedBefore === 0) return words
  const missed = point.weeksMissedBefore
  return `${words} (${missed} ${missed === 1 ? 'week' : 'weeks'} not logged in between)`
}
