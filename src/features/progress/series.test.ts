import { describe, expect, it } from 'vitest'
import {
  barGeometry,
  daysBetween,
  entriesIn,
  fixedScale,
  lineGeometry,
  missingMarks,
  nearestIndex,
  niceScale,
  niceStep,
  NOT_LOGGED_STUB,
  tickLabel,
  xTicks,
  zeroScale,
  type LineBox,
  type SeriesPoint,
} from './series'

const BOX: LineBox = {
  width: 340,
  height: 200,
  padLeft: 40,
  padRight: 10,
  padTop: 10,
  padBottom: 30,
}
const WINDOW = { from: '2026-10-05', to: '2026-12-14' }

function line(days: [string, number][]): SeriesPoint[] {
  return days.map(([day, value]) => ({ day, value }))
}

describe('daysBetween and niceStep', () => {
  it('counts whole days', () => {
    expect(daysBetween('2026-12-01', '2026-12-14')).toBe(13)
    expect(daysBetween('2026-12-14', '2026-12-14')).toBe(0)
    expect(daysBetween('2026-02-27', '2026-03-02')).toBe(3)
  })

  it('rounds a step up to a friendly number', () => {
    expect(niceStep(0.9)).toBe(1)
    expect(niceStep(1.2)).toBe(2)
    expect(niceStep(2.3)).toBe(2.5)
    expect(niceStep(3.1)).toBe(5)
    expect(niceStep(7)).toBe(10)
    expect(niceStep(0.03)).toBeCloseTo(0.05)
  })
})

describe('scales', () => {
  it('centres on the data and never covers less than the minimum span', () => {
    const scale = niceScale([80.1, 80.3], 2)
    expect(scale.high - scale.low).toBeGreaterThanOrEqual(2)
    expect(scale.low).toBeLessThan(80.1)
    expect(scale.high).toBeGreaterThan(80.3)
  })

  it('has round gridlines inside the scale', () => {
    const scale = niceScale([79, 83], 2)
    expect(scale.ticks.length).toBeGreaterThanOrEqual(2)
    for (const tick of scale.ticks) {
      expect(tick).toBeGreaterThanOrEqual(scale.low)
      expect(tick).toBeLessThanOrEqual(scale.high)
      expect(tick % scale.step).toBeCloseTo(0)
    }
  })

  it('stretches with the data when the data is wider than the minimum', () => {
    const scale = niceScale([60, 90], 2)
    expect(scale.low).toBeLessThan(60)
    expect(scale.high).toBeGreaterThan(90)
  })

  it('starts bars at zero with room for the target, even with no values', () => {
    const empty = zeroScale([], 7)
    expect(empty.low).toBe(0)
    expect(empty.high).toBeGreaterThan(7)
    const high = zeroScale([12, 3], 7)
    expect(high.high).toBeGreaterThan(12)
    expect(high.ticks.every((tick) => tick > 0)).toBe(true)
  })

  it('holds a fixed scale and labels ticks with as many decimals as the step needs', () => {
    const fixed = fixedScale(1, 5, [1, 2, 3, 4, 5])
    expect(fixed).toMatchObject({ low: 1, high: 5, step: 1 })
    expect(tickLabel(80, 1)).toBe('80')
    expect(tickLabel(80.5, 0.5)).toBe('80.5')
    expect(tickLabel(80.25, 0.05)).toBe('80.25')
  })
})

describe('xTicks: labels that fit the width', () => {
  it('labels every week for a short range', () => {
    const ticks = xTicks({ from: '2026-11-16', to: '2026-12-14' }, 600)
    expect(ticks.map((tick) => tick.day)).toEqual([
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
      '2026-12-14',
    ])
    expect(ticks[0]?.label).toBe('16 Nov')
  })

  it('thins out the labels as the room shrinks, never crowding them', () => {
    const wide = xTicks(WINDOW, 600)
    const narrow = xTicks(WINDOW, 200)
    expect(narrow.length).toBeLessThan(wide.length)
    expect(narrow.length).toBeLessThanOrEqual(Math.floor(200 / 60))
  })

  it('switches to months for a long range, with the year at the turn of the year', () => {
    const ticks = xTicks({ from: '2025-12-15', to: '2026-12-14' }, 300)
    expect(ticks.length).toBeLessThanOrEqual(5)
    expect(ticks.length).toBeGreaterThan(1)
    for (const tick of ticks) expect(tick.day.endsWith('-01')).toBe(true)
    expect(ticks.some((tick) => tick.label.includes('26') || tick.label.includes('25'))).toBe(true)
  })

  it('only gives days inside the window', () => {
    for (const tick of xTicks(WINDOW, 340)) {
      expect(tick.day >= WINDOW.from && tick.day <= WINDOW.to).toBe(true)
    }
  })
})

describe('entriesIn', () => {
  const all = line([
    ['2026-09-28', 82],
    ['2026-10-12', 81],
    ['2026-10-19', 80.5],
    ['2026-12-07', 80],
  ])

  it('keeps the entries in the window and compares each with the one before, even outside it', () => {
    const entries = entriesIn(all, WINDOW)
    expect(entries.map((entry) => entry.day)).toEqual(['2026-10-12', '2026-10-19', '2026-12-07'])
    expect(entries[0]).toMatchObject({ delta: -1, previousDay: '2026-09-28', weeksMissedBefore: 1 })
  })

  it('counts the weeks not logged between two entries', () => {
    const entries = entriesIn(all, WINDOW)
    expect(entries[1]).toMatchObject({ delta: -0.5, weeksMissedBefore: 0 })
    expect(entries[2]).toMatchObject({ delta: -0.5, weeksMissedBefore: 6 })
  })

  it('has no change for the very first entry', () => {
    expect(entriesIn(all, { from: '2026-09-01', to: WINDOW.to })[0]).toMatchObject({
      delta: null,
      previousDay: null,
      weeksMissedBefore: 0,
    })
  })

  it('marks the starting point', () => {
    const [first] = entriesIn([{ day: '2026-10-12', value: 82, isBaseline: true }], WINDOW)
    expect(first?.isBaseline).toBe(true)
  })

  it('has nothing for a window with no entries', () => {
    expect(entriesIn(all, { from: '2026-11-01', to: '2026-11-30' })).toEqual([])
  })
})

describe('lineGeometry', () => {
  const scale = niceScale([79, 83], 2)

  it('puts the oldest day at the left edge and the newest at the right', () => {
    const geometry = lineGeometry(
      line([
        [WINDOW.from, 80],
        [WINDOW.to, 81],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    expect(geometry.points[0]?.x).toBeCloseTo(BOX.padLeft)
    expect(geometry.points[1]?.x).toBeCloseTo(BOX.width - BOX.padRight)
  })

  it('draws a higher value higher on the chart', () => {
    const geometry = lineGeometry(
      line([
        ['2026-11-02', 79.5],
        ['2026-11-09', 82.5],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    const [low, high] = geometry.points
    expect(high && low && high.y < low.y).toBe(true)
    for (const point of geometry.points) {
      expect(point.y).toBeGreaterThanOrEqual(BOX.padTop)
      expect(point.y).toBeLessThanOrEqual(BOX.height - BOX.padBottom)
    }
  })

  it('draws weekly entries as one solid line with no bridge', () => {
    const geometry = lineGeometry(
      line([
        ['2026-11-02', 80],
        ['2026-11-09', 80.2],
        ['2026-11-16', 79.9],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    expect(geometry.solid).toHaveLength(1)
    expect(geometry.bridges).toEqual([])
  })

  it('bridges a missing week with a dashed line instead of breaking or dropping to zero', () => {
    const geometry = lineGeometry(
      line([
        ['2026-11-02', 80],
        ['2026-11-09', 80.2],
        ['2026-11-23', 79.8],
        ['2026-11-30', 79.7],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    expect(geometry.solid).toHaveLength(2)
    expect(geometry.bridges).toHaveLength(1)
    expect(geometry.bridges[0]).toMatch(/^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/)
    // No point sits at the value of zero: every y is inside the plot.
    for (const point of geometry.points) expect(point.y).toBeLessThan(BOX.height - BOX.padBottom)
  })

  it('draws a lone entry between gaps as a dot with bridges on both sides', () => {
    const geometry = lineGeometry(
      line([
        ['2026-10-12', 80],
        ['2026-11-02', 79.5],
        ['2026-12-07', 79],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    expect(geometry.solid).toEqual([])
    expect(geometry.bridges).toHaveLength(2)
    expect(geometry.points).toHaveLength(3)
  })

  it('draws nothing for a window with no entries', () => {
    const geometry = lineGeometry(line([['2026-01-05', 80]]), WINDOW, scale, BOX, 7)
    expect(geometry.points).toEqual([])
    expect(geometry.solid).toEqual([])
    expect(geometry.bridges).toEqual([])
    expect(geometry.grid.length).toBeGreaterThan(0)
  })

  it('draws a single entry as a point and no line', () => {
    const geometry = lineGeometry(line([['2026-11-02', 80]]), WINDOW, scale, BOX, 7)
    expect(geometry.points).toHaveLength(1)
    expect(geometry.solid).toEqual([])
  })

  it('has gridlines with their labels, inside the plot, and an axis under them', () => {
    const geometry = lineGeometry(line([['2026-11-02', 80]]), WINDOW, scale, BOX, 7)
    expect(geometry.grid.map((grid) => grid.label)).toEqual(scale.ticks.map((tick) => String(tick)))
    expect(geometry.axisY).toBe(BOX.height - BOX.padBottom)
  })

  it('does not draw a bridge when the gap limit is large (irregular entries such as ratings)', () => {
    const geometry = lineGeometry(
      line([
        ['2026-10-12', 3.5],
        ['2026-12-07', 4],
      ]),
      WINDOW,
      scale,
      BOX,
      100_000,
    )
    expect(geometry.bridges).toEqual([])
    expect(geometry.solid).toHaveLength(1)
  })
})

describe('missingMarks', () => {
  const scale = niceScale([79, 83], 2)

  it('puts one mark per missed week along the bridge', () => {
    const geometry = lineGeometry(
      line([
        ['2026-11-02', 80],
        ['2026-11-23', 81],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    const marks = missingMarks(geometry.points)
    expect(marks).toHaveLength(2)
    const [a, b] = geometry.points
    for (const mark of marks) {
      expect(a && b && mark.x > a.x && mark.x < b.x).toBe(true)
    }
  })

  it('has none for consecutive weeks, and none when the entry before is out of view', () => {
    const consecutive = lineGeometry(
      line([
        ['2026-11-02', 80],
        ['2026-11-09', 81],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    expect(missingMarks(consecutive.points)).toEqual([])
    const cut = lineGeometry(
      line([
        ['2026-09-07', 80],
        ['2026-10-12', 81],
      ]),
      WINDOW,
      scale,
      BOX,
      7,
    )
    expect(missingMarks(cut.points)).toEqual([])
  })

  it('draws at most a dozen marks for a very long gap', () => {
    const geometry = lineGeometry(
      line([
        ['2025-12-15', 80],
        ['2026-12-14', 81],
      ]),
      { from: '2025-12-15', to: '2026-12-14' },
      scale,
      BOX,
      7,
    )
    expect(missingMarks(geometry.points)).toHaveLength(12)
  })
})

describe('nearestIndex', () => {
  it('finds the closest x, and -1 for none', () => {
    expect(nearestIndex([10, 50, 90], 40)).toBe(1)
    expect(nearestIndex([10, 50, 90], 100)).toBe(2)
    expect(nearestIndex([10, 50, 90], -20)).toBe(0)
    expect(nearestIndex([], 5)).toBe(-1)
  })
})

describe('barGeometry', () => {
  const scale = zeroScale([6, 8], 7)
  const week = { from: '2026-12-07', to: '2026-12-13' }

  it('draws a bar from the axis up to its value, taller for a bigger value', () => {
    const geometry = barGeometry(
      [
        { start: '2026-12-07', end: '2026-12-07', value: 4 },
        { start: '2026-12-08', end: '2026-12-08', value: 8 },
      ],
      week,
      scale,
      BOX,
      7,
    )
    const [short, tall] = geometry.rects
    expect(short && tall && tall.height > short.height).toBe(true)
    expect(short && short.y + short.height).toBeCloseTo(geometry.axisY)
    expect(geometry.targetY).not.toBeNull()
  })

  it('draws a slot with nothing logged as a short outline, never as a zero bar', () => {
    const geometry = barGeometry(
      [{ start: '2026-12-09', end: '2026-12-09', value: null }],
      week,
      scale,
      BOX,
      7,
    )
    const [rect] = geometry.rects
    expect(rect?.empty).toBe(true)
    expect(rect?.height).toBe(NOT_LOGGED_STUB)
  })

  it('keeps a bar for a real zero visible, as a sliver, apart from the outline for not logged', () => {
    const geometry = barGeometry(
      [{ start: '2026-12-09', end: '2026-12-09', value: 0 }],
      week,
      scale,
      BOX,
      7,
    )
    expect(geometry.rects[0]).toMatchObject({ empty: false })
    expect(geometry.rects[0]?.height).toBeGreaterThanOrEqual(2)
  })

  it('makes a week bar seven days wide and keeps bars inside the plot', () => {
    const window = { from: '2026-10-05', to: '2026-12-13' }
    const geometry = barGeometry(
      [
        { start: '2026-10-05', end: '2026-10-11', value: 7 },
        { start: '2026-10-12', end: '2026-10-18', value: 6 },
      ],
      window,
      scale,
      BOX,
      7,
    )
    const [first, second] = geometry.rects
    expect(first && second && Math.abs(first.width - second.width) < 0.01).toBe(true)
    expect(first && first.x >= BOX.padLeft - 0.01).toBe(true)
    for (const rect of geometry.rects) {
      expect(rect.x + rect.width).toBeLessThanOrEqual(BOX.width - BOX.padRight + 0.01)
    }
  })

  it('has no target line when there is no target', () => {
    expect(barGeometry([], week, scale, BOX, null).targetY).toBeNull()
  })
})
