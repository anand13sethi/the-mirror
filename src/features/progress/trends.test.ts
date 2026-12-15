import { describe, expect, it } from 'vitest'
import type { BodyCheckin } from '@/features/checkins'
import {
  bodyTrend,
  chartGeometry,
  describeChange,
  formatValue,
  TREND_METRICS,
  trendEmptyText,
} from './trends'

// Mondays of December 2026, plus the weeks before. Fake numbers only.
const W1 = '2026-11-23'
const W2 = '2026-11-30'
const W3 = '2026-12-07'
const W4 = '2026-12-14'

function entry(weekStart: string, overrides: Partial<BodyCheckin> = {}): BodyCheckin {
  return {
    id: `b-${weekStart}-${String(overrides.isJoin ?? false)}`,
    weekStart,
    isJoin: false,
    weightKg: null,
    waistCm: null,
    bodyFatPct: null,
    ...overrides,
  }
}

const weight = TREND_METRICS[0]
if (!weight) throw new Error('no weight metric')

describe('bodyTrend: the series', () => {
  it('has nothing to draw when nothing is logged', () => {
    const trend = bodyTrend([], 'weight')
    expect(trend.slots).toEqual([])
    expect(trend.logged).toBe(0)
    expect(trend.latest).toBeNull()
    expect(trendEmptyText(trend)).toBe('Not logged')
  })

  it('ignores weeks where this measure is blank, and keeps the other measures separate', () => {
    const rows = [entry(W1, { waistCm: 90 }), entry(W2, { weightKg: 80 })]
    expect(bodyTrend(rows, 'weight').slots.map((s) => s.value)).toEqual([80])
    expect(bodyTrend(rows, 'waist').slots.map((s) => s.value)).toEqual([90])
    expect(bodyTrend(rows, 'bodyFat').slots).toEqual([])
  })

  it('asks for a second week when there is only one point', () => {
    const trend = bodyTrend([entry(W1, { weightKg: 80 })], 'weight')
    expect(trend.logged).toBe(1)
    expect(trendEmptyText(trend)).toBe('Log two weeks to see a trend')
    expect(trend.weekly).toBeNull()
    expect(trend.overall).toBeNull()
  })

  it('leaves a missing week as a gap, never as a zero', () => {
    const trend = bodyTrend([entry(W1, { weightKg: 81 }), entry(W3, { weightKg: 80 })], 'weight')
    expect(trend.slots.map((s) => [s.weekStart, s.value])).toEqual([
      [W1, 81],
      [W2, null],
      [W3, 80],
    ])
    expect(trendEmptyText(trend)).toBe('')
  })

  it('draws the baseline as the starting point, unless that week has its own weekly value', () => {
    const rows = [entry(W1, { isJoin: true, weightKg: 82 }), entry(W2, { weightKg: 81 })]
    expect(bodyTrend(rows, 'weight').slots).toEqual([
      { weekStart: W1, value: 82, isBaseline: true },
      { weekStart: W2, value: 81, isBaseline: false },
    ])
    const sameWeek = [entry(W1, { isJoin: true, weightKg: 82 }), entry(W1, { weightKg: 81 })]
    expect(bodyTrend(sameWeek, 'weight').slots).toEqual([
      { weekStart: W1, value: 81, isBaseline: false },
    ])
  })
})

describe('bodyTrend: changes', () => {
  const rows = [
    entry(W1, { isJoin: true, weightKg: 82.4 }),
    entry(W2, { weightKg: 81.9 }),
    entry(W3, { weightKg: 81.2 }),
    entry(W4, { weightKg: 81 }),
  ]

  it('works out the weekly change against the week before, to one decimal', () => {
    const trend = bodyTrend(rows, 'weight')
    expect(trend.weekly).toEqual({ delta: -0.2, since: { kind: 'last-week' } })
    expect(describeChange(trend.weekly, weight)).toBe('0.2 kg lower than last week')
  })

  it('works out the overall change since the baseline', () => {
    const trend = bodyTrend(rows, 'weight')
    expect(trend.overall).toEqual({ delta: -1.4, since: { kind: 'start' } })
    expect(describeChange(trend.overall, weight)).toBe('1.4 kg lower since you started')
  })

  it('says higher in words, with no sign', () => {
    const trend = bodyTrend([entry(W3, { weightKg: 80 }), entry(W4, { weightKg: 80.6 })], 'weight')
    expect(describeChange(trend.weekly, weight)).toBe('0.6 kg higher than last week')
  })

  it('names the week it compares with when the week before was not logged', () => {
    const trend = bodyTrend([entry(W1, { weightKg: 81 }), entry(W3, { weightKg: 80.5 })], 'weight')
    expect(trend.weekly).toEqual({ delta: -0.5, since: { kind: 'week-of', weekStart: W1 } })
    expect(describeChange(trend.weekly, weight)).toBe('0.5 kg lower than the week of 23 Nov')
  })

  it('measures overall from the first weekly entry when there is no baseline', () => {
    const trend = bodyTrend([entry(W1, { weightKg: 81 }), entry(W2, { weightKg: 80 })], 'weight')
    expect(trend.overall).toEqual({ delta: -1, since: { kind: 'week-of', weekStart: W1 } })
  })

  it('has an overall change from the baseline with a single weekly entry, but no weekly change', () => {
    const trend = bodyTrend(
      [entry(W1, { isJoin: true, weightKg: 82 }), entry(W2, { weightKg: 81.5 })],
      'weight',
    )
    expect(trend.weekly).toBeNull()
    expect(trend.overall?.delta).toBe(-0.5)
  })

  it('writes no change as "Same", and a missing change as "Not logged"', () => {
    const flat = bodyTrend([entry(W3, { weightKg: 80 }), entry(W4, { weightKg: 80 })], 'weight')
    expect(describeChange(flat.weekly, weight)).toBe('Same as last week')
    expect(describeChange(null, weight)).toBe('Not logged')
  })

  it('uses plain units for waist and body fat', () => {
    const waist = bodyTrend([entry(W3, { waistCm: 90 }), entry(W4, { waistCm: 89.5 })], 'waist')
    expect(describeChange(waist.weekly, waist.metric)).toBe('0.5 cm lower than last week')
    const fat = bodyTrend(
      [entry(W3, { bodyFatPct: 24 }), entry(W4, { bodyFatPct: 23.6 })],
      'bodyFat',
    )
    expect(describeChange(fat.weekly, fat.metric)).toBe(
      '0.4 percentage points lower than last week',
    )
  })

  it('never produces a negative zero', () => {
    const trend = bodyTrend([entry(W3, { weightKg: 80.04 }), entry(W4, { weightKg: 80 })], 'weight')
    expect(Object.is(trend.weekly?.delta, 0)).toBe(true)
  })
})

describe('formatValue', () => {
  it('writes a blank as "Not logged", never zero', () => {
    expect(formatValue(null, weight)).toBe('Not logged')
    expect(formatValue(80.2, weight)).toBe('80.2 kg')
  })
})

describe('chartGeometry', () => {
  const box = { width: 300, height: 200, padX: 10, padTop: 20, padBottom: 20 }

  it('spreads the weeks across the width, newest on the right', () => {
    const trend = bodyTrend(
      [entry(W1, { weightKg: 82 }), entry(W2, { weightKg: 81 }), entry(W3, { weightKg: 80 })],
      'weight',
    )
    const { points } = chartGeometry(trend.slots, weight, box)
    expect(points.map((p) => p.x)).toEqual([10, 150, 290])
    // Lower weight sits lower on the page.
    expect(points[0]?.y).toBeLessThan(points[2]?.y ?? 0)
  })

  it('breaks the line at a gap instead of drawing a zero', () => {
    const trend = bodyTrend(
      [
        entry(W1, { weightKg: 82 }),
        entry(W2, { weightKg: 81.5 }),
        // W3 is not logged
        entry(W4, { weightKg: 80 }),
      ],
      'weight',
    )
    const { points, segments } = chartGeometry(trend.slots, weight, box)
    expect(points).toHaveLength(3)
    // One line for the first two weeks; the lone point after the gap is a dot only.
    expect(segments).toHaveLength(1)
    expect(segments[0]).toMatch(/^M.* L.*$/)
  })

  it('keeps small wobbles small: the range is never narrower than the measure’s minimum', () => {
    const trend = bodyTrend([entry(W3, { weightKg: 80 }), entry(W4, { weightKg: 80.2 })], 'weight')
    const { points } = chartGeometry(trend.slots, weight, box)
    const rise = Math.abs((points[0]?.y ?? 0) - (points[1]?.y ?? 0))
    // 0.2 kg out of at least a 2 kg range is a tenth of the plot height or less.
    expect(rise).toBeLessThan((200 - 20 - 20) * 0.11)
  })

  it('centres a single point and draws nothing for no data', () => {
    const one = bodyTrend([entry(W4, { weightKg: 80 })], 'weight')
    expect(chartGeometry(one.slots, weight, box).points[0]?.x).toBe(150)
    expect(chartGeometry([], weight, box).points).toEqual([])
  })
})
