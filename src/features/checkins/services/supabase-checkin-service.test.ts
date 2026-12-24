import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { supabaseCheckinService } from './supabase-checkin-service'

type Result = { data: unknown; error: unknown }
type Call = [method: string, args: unknown[]]
type Chain = Promise<Result> & Record<string, unknown>

const METHODS = ['select', 'eq', 'gte', 'lte', 'lt', 'order', 'insert', 'single'] as const

const mocks = vi.hoisted(() => ({
  from: vi.fn<(table: string) => unknown>(),
  rpc: vi.fn<(name: string) => Promise<Result>>(),
}))
vi.mock('@/lib/supabase/client', () => ({
  getSupabase: () => ({ from: mocks.from, rpc: mocks.rpc }),
}))

/** A query that records each call and resolves to `result` when awaited. */
function query(result: Result) {
  const calls: Call[] = []
  const builder = Promise.resolve(result) as Chain
  for (const method of METHODS) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, args])
      return builder
    }
  }
  return { builder, calls }
}

function useQuery(result: Result) {
  const { builder, calls } = query(result)
  mocks.from.mockReturnValue(builder)
  return { calls, from: mocks.from }
}

const DAILY_ROW = {
  id: 'daily-1',
  day: '2026-12-14',
  sleep_hours: 6.9,
  workout: null,
  steps_k: 8,
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseCheckinService reads', () => {
  it('reads only the caller’s rows for the week and maps them to app shapes', async () => {
    const { calls, from } = useQuery({ data: [DAILY_ROW], error: null })
    const rows = await supabaseCheckinService.listDailyCheckins(
      'user-1',
      '2026-12-14',
      '2026-12-20',
    )
    expect(from).toHaveBeenCalledWith('daily_checkins')
    expect(calls).toEqual(
      expect.arrayContaining([
        ['eq', ['user_id', 'user-1']],
        ['gte', ['day', '2026-12-14']],
        ['lte', ['day', '2026-12-20']],
      ]),
    )
    expect(rows).toEqual([
      { id: 'daily-1', day: '2026-12-14', sleepHours: 6.9, workout: null, stepsK: 8 },
    ])
  })

  it('turns workout posts into the IST days they were posted on', async () => {
    // 19:00 UTC on the 14th is 00:30 IST on the 15th.
    const { calls } = useQuery({
      data: [{ created_at: '2026-12-14T19:00:00.000Z' }],
      error: null,
    })
    const days = await supabaseCheckinService.listWorkoutPostDays(
      'user-1',
      '2026-12-14',
      '2026-12-20',
    )
    expect(days).toEqual(['2026-12-15'])
    expect(calls).toEqual(
      expect.arrayContaining([
        ['eq', ['author_id', 'user-1']],
        ['eq', ['update_category', 'workout']],
        // IST midnight of 14 Dec is 18:30 UTC on 13 Dec; the range ends at IST midnight of 21 Dec.
        ['gte', ['created_at', '2026-12-13T18:30:00.000Z']],
        ['lt', ['created_at', '2026-12-20T18:30:00.000Z']],
      ]),
    )
  })

  it('reads who has checked in today from the function, as names and yes or no only', async () => {
    mocks.rpc.mockResolvedValue({
      data: [
        { user_id: 'u-1', display_name: 'Alice', checked_in: true },
        { user_id: 'u-2', display_name: 'Bob', checked_in: false },
      ],
      error: null,
    })
    const members = await supabaseCheckinService.listCheckedInToday()
    expect(mocks.rpc).toHaveBeenCalledWith('checked_in_today')
    expect(members).toEqual([
      { userId: 'u-1', displayName: 'Alice', checkedIn: true },
      { userId: 'u-2', displayName: 'Bob', checkedIn: false },
    ])
  })

  it('explains a failed who-checked-in read without the server text', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    })
    const failure = await supabaseCheckinService
      .listCheckedInToday()
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).message).not.toMatch(/permission denied/)
  })

  it('reads body check-ins for the caller, newest week first', async () => {
    const { calls } = useQuery({
      data: [
        {
          id: 'body-1',
          week_start: '2026-12-14',
          is_join: false,
          weight_kg: null,
          waist_cm: null,
          body_fat_pct: null,
        },
      ],
      error: null,
    })
    const rows = await supabaseCheckinService.listBodyCheckins('user-1')
    expect(calls).toContainEqual(['eq', ['user_id', 'user-1']])
    expect(calls).toContainEqual(['order', ['week_start', { ascending: false }]])
    expect(rows[0]).toEqual({
      id: 'body-1',
      weekStart: '2026-12-14',
      isJoin: false,
      weightKg: null,
      waistCm: null,
      bodyFatPct: null,
    })
  })
})

describe('supabaseCheckinService saves', () => {
  it('inserts the daily check-in with blanks as null', async () => {
    const { calls } = useQuery({ data: DAILY_ROW, error: null })
    await supabaseCheckinService.saveDailyCheckin({
      userId: 'user-1',
      day: '2026-12-14',
      sleepHours: null,
      workout: null,
      stepsK: null,
    })
    expect(calls[0]).toEqual([
      'insert',
      [{ user_id: 'user-1', day: '2026-12-14', sleep_hours: null, workout: null, steps_k: null }],
    ])
  })

  it('explains a second save of the day in neutral words, not the server text', async () => {
    useQuery({
      data: null,
      error: { code: '23505', message: 'duplicate key value violates unique constraint' },
    })
    const failure = await supabaseCheckinService
      .saveDailyCheckin({
        userId: 'user-1',
        day: '2026-12-14',
        sleepHours: 7,
        workout: true,
        stepsK: 8,
      })
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('validation')
    expect((failure as AppError).message).toBe("You've already saved today's check-in.")
    expect((failure as AppError).message).not.toMatch(/duplicate|constraint/)
  })

  it("explains a save after the 11:55 PM cut-off in the cut-off's own words", async () => {
    useQuery({
      data: null,
      error: { code: 'MR001', message: "today's check-in closed at 11:55 PM IST" },
    })
    const failure = await supabaseCheckinService
      .saveDailyCheckin({
        userId: 'user-1',
        day: '2026-12-14',
        sleepHours: 7,
        workout: true,
        stepsK: 8,
      })
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('validation')
    expect((failure as AppError).message).toBe("Today's check-in closed at 11:55 PM.")
  })

  it('explains a refused save (not today, or no access) without the server text', async () => {
    useQuery({
      data: null,
      error: { code: '42501', message: 'new row violates row-level security policy' },
    })
    const failure = await supabaseCheckinService
      .saveDailyCheckin({
        userId: 'user-1',
        day: '2026-12-13',
        sleepHours: 7,
        workout: true,
        stepsK: 8,
      })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).toMatch(/only be saved for today/)
    expect((failure as AppError).message).not.toMatch(/row-level/)
  })

  it('gives the baseline and the weekly entry their own already-saved copy', async () => {
    useQuery({ data: null, error: { code: '23505', message: 'duplicate key' } })
    const join = await supabaseCheckinService
      .saveBodyCheckin({
        userId: 'user-1',
        weekStart: '2026-12-14',
        isJoin: true,
        weightKg: null,
        waistCm: null,
        bodyFatPct: null,
      })
      .catch((error: unknown) => error)
    expect((join as AppError).message).toBe('Your baseline is already saved.')

    useQuery({ data: null, error: { code: '23505', message: 'duplicate key' } })
    const weekly = await supabaseCheckinService
      .saveBodyCheckin({
        userId: 'user-1',
        weekStart: '2026-12-14',
        isJoin: false,
        weightKg: 80,
        waistCm: null,
        bodyFatPct: null,
      })
      .catch((error: unknown) => error)
    expect((weekly as AppError).message).toBe("This week's body check-in is already saved.")
  })

  it('maps any other failure to a safe message with the server text kept only in cause', async () => {
    useQuery({ data: null, error: { code: 'XX000', message: 'secret detail from the server' } })
    const failure = await supabaseCheckinService
      .saveDailyCheckin({
        userId: 'user-1',
        day: '2026-12-14',
        sleepHours: 7,
        workout: true,
        stepsK: 8,
      })
      .catch((error: unknown) => error)
    expect((failure as AppError).code).toBe('unknown')
    expect((failure as AppError).message).not.toContain('secret')
  })
})
