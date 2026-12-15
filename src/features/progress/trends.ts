import { addDays, type BodyCheckin } from '@/features/checkins'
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

/** One week on the chart's horizontal axis. A week with no value is a gap, never a zero. */
export type TrendSlot = {
  weekStart: string
  value: number | null
  /** The join baseline, drawn as the starting point. */
  isBaseline: boolean
}

/** What a change is measured against. */
export type ChangeSince =
  { kind: 'last-week' } | { kind: 'week-of'; weekStart: string } | { kind: 'start' }

export type Change = {
  /** Later value minus earlier value, rounded to one decimal. Never negative zero. */
  delta: number
  since: ChangeSince
}

export type Trend = {
  metric: TrendMetricInfo
  /** Consecutive weeks from the first to the last value, with gaps as `null`. Empty when nothing is logged. */
  slots: TrendSlot[]
  /** How many weeks hold a value (the baseline counts when it is drawn). */
  logged: number
  /** The newest weekly value, if any. */
  latest: { weekStart: string; value: number } | null
  /** Newest weekly value against the one before it. Needs two weekly entries. */
  weekly: Change | null
  /** Newest weekly value against the baseline, or the first weekly value when there is no baseline. */
  overall: Change | null
}

const round1 = (value: number): number => {
  const rounded = Math.round(value * 10) / 10
  return rounded === 0 ? 0 : rounded // turns -0 into 0
}

/**
 * The private trend of one body measure from the caller's own entries. Weekly entries are the
 * series; the baseline is drawn as the starting point (unless that same week has its own weekly
 * value) and is what the overall change is measured from. Missing weeks stay `null`.
 */
export function bodyTrend(rows: readonly BodyCheckin[], key: TrendMetric): Trend {
  const metric = TREND_METRICS.find((item) => item.key === key) ?? TREND_METRICS[0]
  if (metric === undefined) throw new Error('No trend metrics.')

  const byWeek = new Map<string, number>()
  for (const row of rows) {
    const value = metric.read(row)
    if (!row.isJoin && value !== null) byWeek.set(row.weekStart, value)
  }
  const weekly = [...byWeek.entries()]
    .map(([weekStart, value]) => ({ weekStart, value }))
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))

  const baselineRow = rows.find((row) => row.isJoin)
  const baselineValue = baselineRow ? metric.read(baselineRow) : null
  const drawBaseline =
    baselineRow !== undefined && baselineValue !== null && !byWeek.has(baselineRow.weekStart)

  const plotted: TrendSlot[] = weekly.map((point) => ({ ...point, isBaseline: false }))
  if (drawBaseline) {
    plotted.push({ weekStart: baselineRow.weekStart, value: baselineValue, isBaseline: true })
    plotted.sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  }

  const first = plotted[0]
  const last = plotted[plotted.length - 1]
  const known = new Map(plotted.map((slot) => [slot.weekStart, slot]))
  const slots: TrendSlot[] = []
  if (first && last) {
    for (let week = first.weekStart; week <= last.weekStart; week = addDays(week, 7)) {
      slots.push(known.get(week) ?? { weekStart: week, value: null, isBaseline: false })
    }
  }

  const newest = weekly[weekly.length - 1]
  const previous = weekly[weekly.length - 2]

  let weeklyChange: Change | null = null
  if (newest && previous) {
    weeklyChange = {
      delta: round1(newest.value - previous.value),
      since:
        previous.weekStart === addDays(newest.weekStart, -7)
          ? { kind: 'last-week' }
          : { kind: 'week-of', weekStart: previous.weekStart },
    }
  }

  let overall: Change | null = null
  if (newest && baselineValue !== null) {
    overall = { delta: round1(newest.value - baselineValue), since: { kind: 'start' } }
  } else if (newest && weekly.length >= 2) {
    const firstWeekly = weekly[0]
    if (firstWeekly) {
      overall = {
        delta: round1(newest.value - firstWeekly.value),
        since: { kind: 'week-of', weekStart: firstWeekly.weekStart },
      }
    }
  }

  return {
    metric,
    slots,
    logged: plotted.length,
    latest: newest ?? null,
    weekly: weeklyChange,
    overall,
  }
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

/** Why there is no trend yet, in one calm line. Empty string when there is something to draw. */
export function trendEmptyText(trend: Trend): string {
  if (trend.logged === 0) return NOT_LOGGED
  if (trend.logged === 1) return 'Log two weeks to see a trend'
  return ''
}

/** A value with its unit ("80.7 kg"), for the chart's labels and its text alternative. */
export function formatValue(value: number | null, metric: TrendMetricInfo): string {
  return value === null ? NOT_LOGGED : `${value} ${metric.unit}`
}

export type ChartPoint = {
  x: number
  y: number
  value: number
  weekStart: string
  isBaseline: boolean
}

export type ChartGeometry = {
  points: ChartPoint[]
  /** One SVG path per run of consecutive weeks, so a gap breaks the line instead of drawing a zero. */
  segments: string[]
  /** The y of the axis line along the bottom. */
  axisY: number
}

/**
 * Pixel positions for the slots in a `width` by `height` box. The vertical range is centred on the
 * data and never smaller than the measure's `minSpan`, so small wobbles stay small.
 */
export function chartGeometry(
  slots: readonly TrendSlot[],
  metric: TrendMetricInfo,
  {
    width,
    height,
    padX,
    padTop,
    padBottom,
  }: Record<'width' | 'height' | 'padX' | 'padTop' | 'padBottom', number>,
): ChartGeometry {
  const values = slots.flatMap((slot) => (slot.value === null ? [] : [slot.value]))
  const axisY = height - padBottom
  if (values.length === 0) return { points: [], segments: [], axisY }

  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(max - min, metric.minSpan)
  const mid = (max + min) / 2
  // A little air above and below the range.
  const low = mid - span * 0.6
  const high = mid + span * 0.6
  const innerHeight = axisY - padTop
  const innerWidth = width - padX * 2

  const xAt = (index: number) =>
    slots.length === 1 ? width / 2 : padX + (index / (slots.length - 1)) * innerWidth
  const yAt = (value: number) => padTop + ((high - value) / (high - low)) * innerHeight

  const points: ChartPoint[] = []
  const segments: string[] = []
  let run: ChartPoint[] = []
  const flush = () => {
    if (run.length >= 2) {
      segments.push(
        run
          .map(
            (point, index) =>
              `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
          )
          .join(' '),
      )
    }
    run = []
  }

  slots.forEach((slot, index) => {
    if (slot.value === null) {
      flush()
      return
    }
    const point: ChartPoint = {
      x: xAt(index),
      y: yAt(slot.value),
      value: slot.value,
      weekStart: slot.weekStart,
      isBaseline: slot.isBaseline,
    }
    points.push(point)
    run.push(point)
  })
  flush()

  return { points, segments, axisY }
}
