import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import {
  supabaseReportHistoryService,
  supabaseWeeklyReportService,
} from './supabase-weekly-report-service'

type Result = { data: unknown; error: unknown }

const mocks = vi.hoisted(() => ({
  rpc: vi.fn<(name: string, args: unknown) => Promise<Result>>(),
  from: vi.fn<(table: string) => unknown>(),
}))
vi.mock('@/lib/supabase/client', () => ({
  getSupabase: () => ({ rpc: mocks.rpc, from: mocks.from }),
}))

// A stored member line, with an email slipped in to prove the mapping drops it.
const STORED = {
  user_id: 'u-alice',
  display_name: 'Alice',
  sleep_days: 7,
  workout_days: 3,
  steps_days: 3,
  targets_hit: 3,
  score: 100,
  streak: 2,
  email: 'alice.fake@example.test',
}

/** A `from('weekly_reports')` chain ending in `maybeSingle`, which resolves to `result`. */
function reportQuery(result: Result) {
  const calls: Array<[string, unknown[]]> = []
  const chain: Record<string, unknown> = {}
  for (const method of ['select', 'order', 'limit']) {
    chain[method] = (...args: unknown[]) => {
      calls.push([method, args])
      return chain
    }
  }
  chain.maybeSingle = () => {
    calls.push(['maybeSingle', []])
    return Promise.resolve(result)
  }
  mocks.from.mockReturnValue(chain)
  return calls
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseWeeklyReportService.latestReport', () => {
  it('reads the newest snapshot with only the stored columns and maps it to app names', async () => {
    const calls = reportQuery({
      data: {
        week_start: '2026-11-02',
        published_at: '2026-11-08T17:30:00Z',
        payload: [STORED],
      },
      error: null,
    })
    const report = await supabaseWeeklyReportService.latestReport()
    expect(mocks.from).toHaveBeenCalledWith('weekly_reports')
    expect(calls).toEqual([
      ['select', ['week_start, payload, published_at']],
      ['order', ['week_start', { ascending: false }]],
      ['limit', [1]],
      ['maybeSingle', []],
    ])
    expect(report).toEqual({
      weekStart: '2026-11-02',
      publishedAt: '2026-11-08T17:30:00Z',
      members: [
        {
          userId: 'u-alice',
          displayName: 'Alice',
          sleepDays: 7,
          workoutDays: 3,
          stepsDays: 3,
          targetsHit: 3,
          score: 100,
          streak: 2,
        },
      ],
    })
    expect(JSON.stringify(report)).not.toMatch(/@|example\.test|email/)
  })

  it('returns null when nothing has been published yet', async () => {
    reportQuery({ data: null, error: null })
    expect(await supabaseWeeklyReportService.latestReport()).toBeNull()
  })

  it('refuses a snapshot whose shape it does not know, with a safe message', async () => {
    reportQuery({
      data: {
        week_start: '2026-11-02',
        published_at: '2026-11-08T17:30:00Z',
        payload: [{ user_id: 'u-alice', display_name: 'Alice', score: 'a lot' }],
      },
      error: null,
    })
    const failure = await supabaseWeeklyReportService
      .latestReport()
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('unknown')
    expect((failure as AppError).message).not.toMatch(/score|Expected|ZodError/)
  })

  it('turns a refused read into a safe AppError, never the server text', async () => {
    reportQuery({ data: null, error: { code: '42501', message: 'permission denied for table' } })
    const failure = await supabaseWeeklyReportService
      .latestReport()
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toMatch(/permission denied/)
  })
})

describe('supabaseReportHistoryService.listOwnWeeks', () => {
  it('asks the database for only the caller’s own lines and maps them', async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: [
        {
          week_start: '2026-12-07',
          sleep_days: 7,
          workout_days: 3,
          steps_days: 3,
          targets_hit: 3,
          streak: 2,
          email: 'alice.fake@example.test',
        },
      ],
      error: null,
    })
    const lines = await supabaseReportHistoryService.listOwnWeeks(52)
    expect(mocks.rpc).toHaveBeenCalledWith('own_report_weeks', { p_limit: 52 })
    expect(mocks.from).not.toHaveBeenCalled()
    expect(lines).toEqual([
      {
        weekStart: '2026-12-07',
        sleepDays: 7,
        workoutDays: 3,
        stepsDays: 3,
        targetsHit: 3,
        streak: 2,
      },
    ])
    expect(JSON.stringify(lines)).not.toMatch(/@|example\.test|email/)
  })

  it('returns an empty list when nothing is published yet', async () => {
    mocks.rpc.mockResolvedValueOnce({ data: [], error: null })
    expect(await supabaseReportHistoryService.listOwnWeeks(52)).toEqual([])
  })

  it('turns a refused read into a safe AppError, never the server text', async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'permission denied for function' },
    })
    const failure = await supabaseReportHistoryService
      .listOwnWeeks(52)
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toMatch(/permission denied/)
  })
})
