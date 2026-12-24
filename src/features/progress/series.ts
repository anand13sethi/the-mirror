import { addDays } from '@/features/checkins'
import { daysIn, type DayWindow } from './ranges'
import { formatShortDay } from './summary'

// The geometry of a line over time, shared by the body charts and the ratings charts. Pure
// functions only: positions in pixels from days and values, so the drawing is plain SVG and the
// rules (gaps, bridges, ticks) can be tested without a browser.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** One entry on a line. */
export type SeriesPoint = {
  /** The day it belongs to, `YYYY-MM-DD` (for a weekly entry, its Monday). */
  day: string
  value: number
  /** The starting point, drawn as a ring. */
  isBaseline?: boolean
}

/** An entry inside a window, with how it compares with the entry before it. */
export type Entry = {
  day: string
  value: number
  isBaseline: boolean
  /** This value minus the entry before it (on any earlier day), or null for the first entry. */
  delta: number | null
  /** The day of the entry before it. */
  previousDay: string | null
  /** Whole weeks with no entry between it and the entry before it. */
  weeksMissedBefore: number
}

/** An entry with its place on the chart, in pixels. */
export type PlotPoint = Entry & { x: number; y: number }

export type YScale = { low: number; high: number; ticks: number[]; step: number }

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000

/** Whole days from `from` to `to`. */
export function daysBetween(from: string, to: string): number {
  return Math.round(dayNumber(to) - dayNumber(from))
}

/** A friendly step (1, 2, 2.5, 5 times a power of ten) no smaller than `raw`. */
export function niceStep(raw: number): number {
  const power = 10 ** Math.floor(Math.log10(raw))
  const base = raw / power
  const nice = [1, 2, 2.5, 5, 10].find((candidate) => base <= candidate + 1e-9) ?? 10
  return nice * power
}

const round = (value: number, places = 4) => Math.round(value * 10 ** places) / 10 ** places

/**
 * A vertical scale for the values: centred on the data, never narrower than `minSpan` (so a 0.2 kg
 * wobble stays a wobble), with a little air, and about `want` gridlines at round numbers.
 */
export function niceScale(values: readonly number[], minSpan: number, want = 3): YScale {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(max - min, minSpan)
  const mid = (max + min) / 2
  const low = mid - span * 0.6
  const high = mid + span * 0.6
  const step = niceStep((high - low) / want)
  const ticks: number[] = []
  for (let tick = Math.ceil(low / step) * step; tick <= high + 1e-9; tick += step) {
    ticks.push(round(tick))
  }
  return { low, high, ticks, step }
}

/** A scale that starts at zero, for bars, and always has room for `target` and a little air above. */
export function zeroScale(values: readonly number[], target: number, want = 3): YScale {
  const top = Math.max(target, ...values) * 1.15
  const step = niceStep(top / want)
  const ticks: number[] = []
  for (let tick = step; tick <= top + 1e-9; tick += step) ticks.push(round(tick))
  return { low: 0, high: top, ticks, step }
}

/** A fixed scale, for values that live on a known range (a rating from 1 to 5). */
export function fixedScale(low: number, high: number, ticks: number[]): YScale {
  return {
    low,
    high,
    ticks,
    step: ticks.length > 1 ? Math.abs((ticks[1] ?? 0) - (ticks[0] ?? 0)) : 1,
  }
}

/** "80", "80.5": as many decimals as the step needs. */
export function tickLabel(value: number, step: number): string {
  const places = step >= 1 ? 0 : step >= 0.1 ? 1 : 2
  return value.toFixed(places)
}

export type XTick = { day: string; label: string }

/** The first day of the month `delta` months after `day`'s month. */
function monthStart(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1))
    .toISOString()
    .slice(0, 10)
}

/** The first Monday on or after `day`. */
function nextMonday(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
  return addDays(day, (8 - weekday) % 7)
}

/**
 * Date labels along the bottom, as many as fit `innerWidth` (about 60px each): every week, every
 * other week, then months, then every two or three months as the range grows. Weekly labels read
 * "7 Dec", month labels "Dec", with the year on January and on the first label when the range
 * crosses a year.
 */
export function xTicks(window: DayWindow, innerWidth: number): XTick[] {
  const room = Math.max(2, Math.floor(innerWidth / 60))
  const span = daysIn(window)
  const crossesYear = window.from.slice(0, 4) !== window.to.slice(0, 4)

  for (const weeks of [1, 2, 4]) {
    const step = weeks * 7
    if (Math.ceil(span / step) <= room) {
      const ticks: XTick[] = []
      for (let day = nextMonday(window.from); day <= window.to; day = addDays(day, step)) {
        ticks.push({ day, label: formatShortDay(day) })
      }
      return ticks
    }
  }
  for (const months of [1, 2, 3, 6]) {
    const ticks: XTick[] = []
    let day = monthStart(window.from, 0)
    if (day < window.from) day = monthStart(window.from, 1)
    for (; day <= window.to; day = monthStart(day, months)) {
      const month = Number(day.slice(5, 7)) - 1
      const label = MONTHS[month] ?? ''
      const withYear = (crossesYear && (month === 0 || ticks.length === 0)) || months >= 6
      ticks.push({ day, label: withYear ? `${label} ${day.slice(2, 4)}` : label })
    }
    if (ticks.length <= room) return ticks
  }
  return []
}

export type LineBox = {
  width: number
  height: number
  padLeft: number
  padRight: number
  padTop: number
  padBottom: number
}

export type LineGeometry = {
  points: PlotPoint[]
  /** One path per run of entries no more than `gapDays` apart. */
  solid: string[]
  /** One path per gap: a dashed line between the two known entries on either side of it. */
  bridges: string[]
  grid: { y: number; label: string }[]
  ticks: { x: number; label: string }[]
  /** The y of the axis along the bottom. */
  axisY: number
  left: number
  right: number
}

/**
 * The entries of `all` that fall inside `window`, oldest first. The entries before the window are
 * only used to say how an entry changed from the one before it.
 */
export function entriesIn(all: readonly SeriesPoint[], window: DayWindow): Entry[] {
  const sorted = [...all].sort((a, b) => a.day.localeCompare(b.day))
  const entries: Entry[] = []
  sorted.forEach((entry, index) => {
    if (entry.day < window.from || entry.day > window.to) return
    const previous = sorted[index - 1]
    entries.push({
      day: entry.day,
      value: entry.value,
      isBaseline: entry.isBaseline === true,
      delta: previous ? round(entry.value - previous.value, 2) : null,
      previousDay: previous?.day ?? null,
      weeksMissedBefore: previous
        ? Math.max(0, Math.round(daysBetween(previous.day, entry.day) / 7) - 1)
        : 0,
    })
  })
  return entries
}

const path = (points: readonly { x: number; y: number }[]) =>
  points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
    .join(' ')

/**
 * Pixel positions for the entries of `all` that fall inside `window`. The entries before the window
 * are only used to say how an entry changed from the one before it. Entries more than `gapDays`
 * apart are joined by a dashed bridge, never by a break and never by a drop to zero.
 */
export function lineGeometry(
  all: readonly SeriesPoint[],
  window: DayWindow,
  scale: YScale,
  box: LineBox,
  gapDays: number,
): LineGeometry {
  const axisY = box.height - box.padBottom
  const left = box.padLeft
  const right = box.width - box.padRight
  const innerWidth = right - left
  const innerHeight = axisY - box.padTop
  const span = Math.max(1, daysBetween(window.from, window.to))
  const xAt = (day: string) => left + (daysBetween(window.from, day) / span) * innerWidth
  const yAt = (value: number) =>
    box.padTop + ((scale.high - value) / (scale.high - scale.low)) * innerHeight

  const points: PlotPoint[] = entriesIn(all, window).map((entry) => ({
    ...entry,
    x: xAt(entry.day),
    y: yAt(entry.value),
  }))

  const solid: string[] = []
  const bridges: string[] = []
  let run: PlotPoint[] = []
  const flush = () => {
    if (run.length >= 2) solid.push(path(run))
    run = []
  }
  points.forEach((point, index) => {
    const before = points[index - 1]
    if (before && daysBetween(before.day, point.day) > gapDays) {
      flush()
      bridges.push(path([before, point]))
    }
    run.push(point)
  })
  flush()

  return {
    points,
    solid,
    bridges,
    grid: scale.ticks.map((tick) => ({ y: yAt(tick), label: tickLabel(tick, scale.step) })),
    ticks: xTicks(window, innerWidth).map((tick) => ({ x: xAt(tick.day), label: tick.label })),
    axisY,
    left,
    right,
  }
}

/** The index of the x closest to `x`, or -1 when there are none. */
export function nearestIndex(xs: readonly number[], x: number): number {
  let best = -1
  let distance = Infinity
  xs.forEach((candidate, index) => {
    const gap = Math.abs(candidate - x)
    if (gap < distance) {
      best = index
      distance = gap
    }
  })
  return best
}

/** The most "not logged" markers drawn along one dashed bridge. */
const MAX_MARKS_PER_GAP = 12

/**
 * Where the weeks that were not logged would have been: evenly along each dashed bridge, one mark
 * per missed week, so a gap is counted and not only drawn. Only for a bridge whose two ends are
 * both in view.
 */
export function missingMarks(points: readonly PlotPoint[]): { x: number; y: number }[] {
  const marks: { x: number; y: number }[] = []
  points.forEach((point, index) => {
    const before = points[index - 1]
    if (!before || point.previousDay !== before.day || point.weeksMissedBefore < 1) return
    const missed = Math.min(point.weeksMissedBefore, MAX_MARKS_PER_GAP)
    for (let step = 1; step <= missed; step++) {
      const share = step / (missed + 1)
      marks.push({
        x: before.x + (point.x - before.x) * share,
        y: before.y + (point.y - before.y) * share,
      })
    }
  })
  return marks
}

/** How tall the dashed outline of a bar with nothing logged is. It marks a place, not a value. */
export const NOT_LOGGED_STUB = 12

export type BarSlot = { start: string; end: string; value: number | null }

export type BarRect = {
  x: number
  y: number
  width: number
  height: number
  /** The middle of the slot, for the tooltip and the date label. */
  center: number
  /** Nothing was logged: the rect is the dashed outline, not a bar. */
  empty: boolean
}

export type BarGeometry = {
  rects: BarRect[]
  grid: { y: number; label: string }[]
  ticks: { x: number; label: string }[]
  /** The y of the target line, or null for no target. */
  targetY: number | null
  axisY: number
  left: number
  right: number
}

/**
 * Pixel positions for bars over a window of days. A bar spans the days it covers, so a week is
 * seven days wide and a day is one; its height is its value on `scale`, which starts at zero.
 * A slot with nothing logged is a short outline and never a zero-height bar.
 */
export function barGeometry(
  slots: readonly BarSlot[],
  window: DayWindow,
  scale: YScale,
  box: LineBox,
  target: number | null,
): BarGeometry {
  const axisY = box.height - box.padBottom
  const left = box.padLeft
  const right = box.width - box.padRight
  const innerWidth = right - left
  const innerHeight = axisY - box.padTop
  const total = daysIn(window)
  const perDay = innerWidth / total
  const dayX = (day: string) => left + daysBetween(window.from, day) * perDay
  const yAt = (value: number) =>
    box.padTop + ((scale.high - value) / (scale.high - scale.low)) * innerHeight

  const rects = slots.map((slot): BarRect => {
    const days = daysBetween(slot.start, slot.end) + 1
    const slotWidth = days * perDay
    const gap = days === 1 ? Math.min(2, slotWidth * 0.25) : Math.min(3, slotWidth * 0.2)
    const x = dayX(slot.start) + gap / 2
    const width = Math.max(1, slotWidth - gap)
    const center = dayX(slot.start) + slotWidth / 2
    if (slot.value === null) {
      return { x, y: axisY - NOT_LOGGED_STUB, width, height: NOT_LOGGED_STUB, center, empty: true }
    }
    const height = Math.max(2, axisY - yAt(slot.value))
    return { x, y: axisY - height, width, height, center, empty: false }
  })

  return {
    rects,
    grid: scale.ticks.map((tick) => ({ y: yAt(tick), label: tickLabel(tick, scale.step) })),
    ticks: xTicks(window, innerWidth).map((tick) => ({
      x: dayX(tick.day) + perDay / 2,
      label: tick.label,
    })),
    targetY: target === null ? null : yAt(target),
    axisY,
    left,
    right,
  }
}
