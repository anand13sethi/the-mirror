import { describe, expect, it } from 'vitest'
import type { BodyCheckin } from '@/features/checkins'
import { entriesIn } from './series'
import {
  bodyRange,
  bodySeries,
  describeChange,
  formatValue,
  metricInfo,
  pointChange,
  TREND_METRICS,
} from './trends'

// Mondays of late 2026. Fake numbers only.
const W0 = '2026-11-16'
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

const weight = metricInfo('weight')
const everything = { from: '2026-10-01', to: '2026-12-20' }

describe('bodySeries', () => {
  it('is empty when nothing is logged', () => {
    expect(bodySeries([], 'weight')).toEqual([])
  })

  it('ignores weeks where this measure is blank, and keeps the measures separate', () => {
    const rows = [entry(W1, { waistCm: 90 }), entry(W2, { weightKg: 80 })]
    expect(bodySeries(rows, 'weight').map((s) => s.value)).toEqual([80])
    expect(bodySeries(rows, 'waist').map((s) => s.value)).toEqual([90])
    expect(bodySeries(rows, 'bodyFat')).toEqual([])
  })

  it('never turns a missing week into a zero entry', () => {
    const series = bodySeries([entry(W1, { weightKg: 81 }), entry(W3, { weightKg: 80 })], 'weight')
    expect(series.map((s) => [s.day, s.value])).toEqual([
      [W1, 81],
      [W3, 80],
    ])
  })

  it('has the baseline as the starting point, unless that week has its own weekly value', () => {
    const rows = [entry(W1, { isJoin: true, weightKg: 82 }), entry(W2, { weightKg: 81 })]
    expect(bodySeries(rows, 'weight')).toEqual([
      { day: W1, value: 82, isBaseline: true },
      { day: W2, value: 81 },
    ])
    const sameWeek = [entry(W1, { isJoin: true, weightKg: 82 }), entry(W1, { weightKg: 81.5 })]
    expect(bodySeries(sameWeek, 'weight')).toEqual([{ day: W1, value: 81.5 }])
  })

  it('lists the entries oldest first whatever order the rows arrive in', () => {
    const rows = [
      entry(W3, { weightKg: 80 }),
      entry(W1, { weightKg: 81 }),
      entry(W2, { weightKg: 80.5 }),
    ]
    expect(bodySeries(rows, 'weight').map((s) => s.day)).toEqual([W1, W2, W3])
  })
})

describe('bodyRange: the latest value and the change over a range', () => {
  it('has no latest and no change for no data', () => {
    const range = bodyRange([], 'weight', everything)
    expect(range.latest).toBeNull()
    expect(range.change).toBeNull()
    expect(range.inWindow).toEqual([])
  })

  it('has a latest value but no change from a single entry', () => {
    const range = bodyRange([entry(W1, { weightKg: 80 })], 'weight', everything)
    expect(range.latest?.value).toBe(80)
    expect(range.change).toBeNull()
  })

  it('reads the change from the first entry in the window to the last, to one decimal', () => {
    const rows = [
      entry(W1, { weightKg: 81.26 }),
      entry(W2, { weightKg: 80.9 }),
      entry(W3, { weightKg: 80.1 }),
    ]
    const range = bodyRange(rows, 'weight', everything)
    expect(range.latest?.value).toBe(80.1)
    expect(range.change).toEqual({ delta: -1.2, since: { kind: 'week-of', weekStart: W1 } })
  })

  it('says "last week" when the first entry is the week before', () => {
    const rows = [entry(W3, { weightKg: 80.5 }), entry(W4, { weightKg: 80.3 })]
    expect(bodyRange(rows, 'weight', everything).change?.since).toEqual({ kind: 'last-week' })
  })

  it('says "since you started" when the first entry is the baseline', () => {
    const rows = [entry(W1, { isJoin: true, weightKg: 82 }), entry(W3, { weightKg: 80 })]
    const range = bodyRange(rows, 'weight', everything)
    expect(range.change).toEqual({ delta: -2, since: { kind: 'start' } })
  })

  it('only looks at entries inside the window', () => {
    const rows = [
      entry(W0, { weightKg: 90 }),
      entry(W3, { weightKg: 80 }),
      entry(W4, { weightKg: 79 }),
    ]
    const range = bodyRange(rows, 'weight', { from: W2, to: '2026-12-20' })
    expect(range.inWindow.map((e) => e.day)).toEqual([W3, W4])
    expect(range.change?.delta).toBe(-1)
  })

  it('has nothing in the window when every entry is older, but remembers the series', () => {
    const range = bodyRange([entry(W0, { weightKg: 90 })], 'weight', { from: W3, to: W4 })
    expect(range.inWindow).toEqual([])
    expect(range.all).toHaveLength(1)
    expect(range.latest).toBeNull()
  })

  it('counts the weeks not logged between the first and last entry', () => {
    const rows = [entry(W1, { weightKg: 81 }), entry(W4, { weightKg: 80 })]
    expect(bodyRange(rows, 'weight', everything).notLoggedWeeks).toBe(2)
    const none = [entry(W1, { weightKg: 81 }), entry(W2, { weightKg: 80 })]
    expect(bodyRange(none, 'weight', everything).notLoggedWeeks).toBe(0)
  })
})

describe('describeChange', () => {
  it('writes lower and higher in words, with no sign and never better or worse', () => {
    expect(describeChange({ delta: -0.2, since: { kind: 'last-week' } }, weight)).toBe(
      '0.2 kg lower than last week',
    )
    expect(describeChange({ delta: 1.7, since: { kind: 'start' } }, weight)).toBe(
      '1.7 kg higher since you started',
    )
    expect(describeChange({ delta: 1, since: { kind: 'week-of', weekStart: W1 } }, weight)).toBe(
      '1.0 kg higher than the week of 23 Nov',
    )
  })

  it('writes no change as "Same", and a missing change as "Not logged"', () => {
    expect(describeChange({ delta: 0, since: { kind: 'last-week' } }, weight)).toBe(
      'Same as last week',
    )
    expect(describeChange({ delta: 0, since: { kind: 'start' } }, weight)).toBe(
      'Same as when you started',
    )
    expect(describeChange(null, weight)).toBe('Not logged')
  })

  it('uses plain units for waist and body fat', () => {
    const [, waist, bodyFat] = TREND_METRICS
    if (!waist || !bodyFat) throw new Error('metrics missing')
    expect(describeChange({ delta: -1.5, since: { kind: 'last-week' } }, waist)).toBe(
      '1.5 cm lower than last week',
    )
    expect(describeChange({ delta: -0.4, since: { kind: 'last-week' } }, bodyFat)).toBe(
      '0.4 percentage points lower than last week',
    )
  })

  it('never produces a negative zero', () => {
    const range = bodyRange(
      [entry(W1, { weightKg: 80.01 }), entry(W2, { weightKg: 80.0 })],
      'weight',
      everything,
    )
    expect(range.change?.delta).toBe(0)
    expect(Object.is(range.change?.delta, -0)).toBe(false)
  })
})

describe('pointChange', () => {
  const rows = [
    entry(W1, { weightKg: 81 }),
    entry(W2, { weightKg: 80.6 }),
    entry(W4, { weightKg: 80.9 }),
  ]
  const [first, second, third] = entriesIn(bodySeries(rows, 'weight'), everything)

  it('says "First entry" for the first one', () => {
    expect(first && pointChange(first, weight)).toBe('First entry')
  })

  it('compares with last week when the entry before is a week earlier', () => {
    expect(second && pointChange(second, weight)).toBe('0.4 kg lower than last week')
  })

  it('names the week it compares with and the weeks not logged in between', () => {
    expect(third && pointChange(third, weight)).toBe(
      '0.3 kg higher than the week of 30 Nov (1 week not logged in between)',
    )
  })
})

describe('formatValue', () => {
  it('writes a blank as "Not logged", never zero', () => {
    expect(formatValue(null, weight)).toBe('Not logged')
    expect(formatValue(80.7, weight)).toBe('80.7 kg')
  })
})
