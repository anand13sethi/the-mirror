import { describe, expect, it } from 'vitest'
import { HISTORY_DAYS } from './history'
import {
  DEFAULT_RANGE,
  daysIn,
  earliestDay,
  MIN_DOMAIN_DAYS,
  parseRange,
  RANGES,
  rangeInfo,
  rangeWindow,
} from './ranges'

const TODAY = '2026-12-14'

describe('ranges', () => {
  it('offers 1M, 3M, 6M, 1Y and All, with 3M as the default', () => {
    expect(RANGES.map((range) => range.key)).toEqual(['1M', '3M', '6M', '1Y', 'All'])
    expect(DEFAULT_RANGE).toBe('3M')
  })

  it('reads a stored value, and falls back to the default for anything else', () => {
    expect(parseRange('1Y')).toBe('1Y')
    expect(parseRange('All')).toBe('All')
    expect(parseRange('2W')).toBe('3M')
    expect(parseRange(null)).toBe('3M')
    expect(parseRange(3)).toBe('3M')
  })

  it('knows how each range reads in a sentence', () => {
    expect(rangeInfo('1M').words).toBe('the last month')
    expect(rangeInfo('All').words).toBe('everything kept')
  })
})

describe('rangeWindow', () => {
  it('ends today and reaches back by the range when there is enough data', () => {
    const window = rangeWindow('1M', TODAY, '2025-01-01')
    expect(window).toEqual({ from: '2026-11-15', to: TODAY })
    expect(daysIn(window)).toBe(30)
    expect(daysIn(rangeWindow('3M', TODAY, null))).toBe(91)
    expect(daysIn(rangeWindow('1Y', TODAY, null))).toBe(365)
  })

  it('does not spend width on days before the first entry', () => {
    expect(rangeWindow('1Y', TODAY, '2026-10-05')).toEqual({ from: '2026-10-05', to: TODAY })
  })

  it('never goes narrower than two weeks, so two entries are not glued together', () => {
    const window = rangeWindow('3M', TODAY, TODAY)
    expect(daysIn(window)).toBe(MIN_DOMAIN_DAYS)
    expect(window.to).toBe(TODAY)
  })

  it('reaches as far back as the history goes for All', () => {
    expect(daysIn(rangeWindow('All', TODAY, null))).toBe(HISTORY_DAYS + 1)
  })

  it('handles no data at all with the full range', () => {
    expect(daysIn(rangeWindow('6M', TODAY, null))).toBe(182)
  })
})

describe('earliestDay', () => {
  it('finds the first day, or null for none', () => {
    expect(earliestDay(['2026-12-01', '2026-10-05', '2026-11-20'])).toBe('2026-10-05')
    expect(earliestDay([])).toBeNull()
  })
})
