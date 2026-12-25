import { describe, expect, it } from 'vitest'
import { CIRCLE_STALE_MS } from '@/lib/query/stale-times'
import { nextReportDueAt, reportStaleTime } from './freshness'

// The week of Monday 2 November 2026 was published on Sunday 8 November at 23:55 IST.
const WEEK = '2026-11-02'
// The next report is due the Sunday after: 15 November at 23:55 IST, which is 18:25 UTC.
const NEXT_DUE = Date.parse('2026-11-15T18:25:00Z')

describe('nextReportDueAt', () => {
  it('is the Sunday a week after the report’s own, at 23:55 IST', () => {
    expect(nextReportDueAt(WEEK)).toBe(NEXT_DUE)
  })
})

describe('reportStaleTime', () => {
  it('keeps a report fresh until the next one is due, and a little past it', () => {
    const readAt = Date.parse('2026-11-09T05:00:00Z')
    const fresh = reportStaleTime({ weekStart: WEEK }, readAt)
    expect(readAt + fresh).toBeGreaterThan(NEXT_DUE)
    expect(readAt + fresh).toBeLessThan(NEXT_DUE + 5 * 60_000)
  })

  it('treats a report read as the new one is being published as stale within minutes', () => {
    // At 23:55:01 on Sunday 8 November a read can still return the report before this one; it is
    // read again once the short publishing grace has passed.
    const readAt = Date.parse('2026-11-08T18:25:01Z')
    expect(reportStaleTime({ weekStart: '2026-10-26' }, readAt)).toBeLessThanOrEqual(2 * 60_000)
  })

  it('asks again every few minutes when nothing is published yet, or a publish is late', () => {
    const readAt = Date.parse('2026-11-16T00:30:00Z')
    expect(reportStaleTime(null, readAt)).toBe(CIRCLE_STALE_MS)
    expect(reportStaleTime(undefined, readAt)).toBe(CIRCLE_STALE_MS)
    expect(reportStaleTime({ weekStart: WEEK }, readAt)).toBe(CIRCLE_STALE_MS)
  })
})
