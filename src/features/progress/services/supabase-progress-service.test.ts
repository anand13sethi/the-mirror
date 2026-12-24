import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import {
  PHOTO_UPLOAD_FAILED,
  PHOTO_WEEK_TAKEN,
  supabaseProgressService,
} from './supabase-progress-service'

type Result = { data: unknown; error: unknown }
type Call = [string, unknown[]]

const mocks = vi.hoisted(() => ({
  from: vi.fn<(table: string) => unknown>(),
  rpc: vi.fn<(name: string, args?: unknown) => Promise<Result>>(),
  upload: vi.fn<(path: string, body: unknown, options: unknown) => Promise<Result>>(),
  remove: vi.fn<(paths: string[]) => Promise<Result>>(),
  createSignedUrls: vi.fn<(paths: string[], seconds: number) => Promise<Result>>(),
  storageFrom: vi.fn<(bucket: string) => unknown>(),
  resizePhoto: vi.fn<(file: File) => Promise<File>>(),
}))

vi.mock('@/lib/supabase/client', () => ({
  getSupabase: () => ({
    from: mocks.from,
    rpc: mocks.rpc,
    storage: { from: mocks.storageFrom },
  }),
}))
vi.mock('@/features/composer', () => ({
  PHOTO_EXTENSIONS: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' },
  PHOTO_MAX_BYTES: 5 * 1024 * 1024,
  resizePhoto: mocks.resizePhoto,
}))

/** A query chain that records each call and resolves to `result`, however it ends. */
function chain(result: Result, calls: Call[] = []) {
  const link: Record<string, unknown> = {}
  for (const method of [
    'select',
    'insert',
    'update',
    'delete',
    'eq',
    'neq',
    'gte',
    'order',
    'limit',
  ]) {
    link[method] = (...args: unknown[]) => {
      calls.push([method, args])
      return link
    }
  }
  link.single = () => {
    calls.push(['single', []])
    return Promise.resolve(result)
  }
  link.maybeSingle = () => {
    calls.push(['maybeSingle', []])
    return Promise.resolve(result)
  }
  link.then = (resolve: (value: Result) => unknown) => Promise.resolve(result).then(resolve)
  return link
}

/** `from()` answers with these chains one after the other, and records every call. */
function queue(...results: Result[]) {
  const calls: Call[] = []
  const tables: string[] = []
  mocks.from.mockImplementation((table) => {
    tables.push(table)
    const next = results.shift()
    if (!next) throw new Error(`unexpected query on ${table}`)
    return chain(next, calls)
  })
  return { calls, tables }
}

const GOAL_ROW = { kind: 'sleep_nights', target: 5, starts_on: '2026-12-14', ends_on: '2027-01-31' }
const ok = (data: unknown): Result => ({ data, error: null })
const failed = (error: unknown): Result => ({ data: null, error })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.storageFrom.mockReturnValue({
    upload: mocks.upload,
    remove: mocks.remove,
    createSignedUrls: mocks.createSignedUrls,
  })
  mocks.remove.mockResolvedValue(ok([]))
  mocks.createSignedUrls.mockResolvedValue(ok([]))
})

describe('supabaseProgressService: goals', () => {
  it('reads the caller’s own goal and maps it to app names', async () => {
    const { calls } = queue(ok(GOAL_ROW))
    await expect(supabaseProgressService.getGoal('u-me')).resolves.toEqual({
      kind: 'sleep_nights',
      target: 5,
      startsOn: '2026-12-14',
      endsOn: '2027-01-31',
    })
    expect(calls).toContainEqual(['eq', ['user_id', 'u-me']])
    expect(calls).toContainEqual(['select', ['kind, target, starts_on, ends_on']])
  })

  it('answers null when there is no goal, and refuses a kind it does not know', async () => {
    queue(ok(null))
    await expect(supabaseProgressService.getGoal('u-me')).resolves.toBeNull()
    queue(ok({ ...GOAL_ROW, kind: 'mystery' }))
    await expect(supabaseProgressService.getGoal('u-me')).rejects.toBeInstanceOf(AppError)
  })

  it('updates the goal that exists and does not insert a second one', async () => {
    const { calls, tables } = queue(ok([GOAL_ROW]))
    const saved = await supabaseProgressService.saveGoal({
      userId: 'u-me',
      kind: 'sleep_nights',
      target: 5,
      endsOn: '2027-01-31',
    })
    expect(saved.target).toBe(5)
    expect(tables).toEqual(['member_goals'])
    expect(calls).toContainEqual([
      'update',
      [{ kind: 'sleep_nights', target: 5, ends_on: '2027-01-31' }],
    ])
    expect(calls.some(([method]) => method === 'insert')).toBe(false)
  })

  it('inserts the first goal for the caller when the update found nothing', async () => {
    const { calls, tables } = queue(ok([]), ok(GOAL_ROW))
    await supabaseProgressService.saveGoal({
      userId: 'u-me',
      kind: 'sleep_nights',
      target: 5,
      endsOn: '2027-01-31',
    })
    expect(tables).toEqual(['member_goals', 'member_goals'])
    expect(calls).toContainEqual([
      'insert',
      [{ user_id: 'u-me', kind: 'sleep_nights', target: 5, ends_on: '2027-01-31' }],
    ])
  })

  it('turns a refused goal into advice and keeps the server’s words out of it', async () => {
    queue(failed({ code: '23514', message: 'new row violates check constraint "goal_target"' }))
    const error = await supabaseProgressService
      .saveGoal({ userId: 'u-me', kind: 'sleep_nights', target: 99, endsOn: '2027-01-31' })
      .catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).message).toBe(
      'That goal could not be saved. Check the target and the end date.',
    )
    expect((error as AppError).message).not.toContain('constraint')
  })

  it('deletes only the caller’s goal', async () => {
    const { calls } = queue(ok(null))
    await supabaseProgressService.deleteGoal('u-me')
    expect(calls).toContainEqual(['delete', []])
    expect(calls).toContainEqual(['eq', ['user_id', 'u-me']])
  })

  it('lists other members’ goals without the weight goal, and drops one it cannot name', async () => {
    const { calls } = queue(
      ok([
        {
          user_id: 'u-bea',
          kind: 'step_days',
          target: 4,
          ends_on: '2027-01-10',
          profile: { display_name: 'Bea' },
        },
        { user_id: 'u-cy', kind: 'weight_kg', target: 70, ends_on: '2027-01-10', profile: null },
        { user_id: 'u-di', kind: 'workout_days', target: 3, ends_on: '2027-01-10', profile: null },
        { user_id: 'u-ed', kind: 'mystery', target: 1, ends_on: '2027-01-10', profile: null },
      ]),
    )
    const goals = await supabaseProgressService.listCircleGoals('u-me', '2026-12-14')
    expect(calls).toContainEqual(['neq', ['user_id', 'u-me']])
    expect(calls).toContainEqual(['neq', ['kind', 'weight_kg']])
    expect(calls).toContainEqual(['gte', ['ends_on', '2026-12-14']])
    // The weight goal is dropped here as well, in case the query ever returned it.
    expect(goals.map((goal) => goal.kind)).toEqual(['step_days', 'workout_days'])
    expect(goals[0]).toMatchObject({ userId: 'u-bea', displayName: 'Bea', target: 4 })
    expect(goals[1]?.displayName).toBe('Member')
    expect(JSON.stringify(goals)).not.toContain('email')
  })
})

describe('supabaseProgressService: photos', () => {
  it('lists the caller’s photos newest first, with a short-lived link for each', async () => {
    const { calls } = queue(
      ok([
        { id: 'p2', week_start: '2026-12-07', path: 'u-me/b.jpg' },
        { id: 'p1', week_start: '2026-11-30', path: 'u-me/a.jpg' },
      ]),
    )
    mocks.createSignedUrls.mockResolvedValue(
      ok([
        { path: 'u-me/b.jpg', signedUrl: 'https://signed.example.test/b', error: null },
        { path: 'u-me/a.jpg', signedUrl: null, error: 'not found' },
      ]),
    )
    const photos = await supabaseProgressService.listPhotos('u-me')
    expect(mocks.storageFrom).toHaveBeenCalledWith('progress-photos')
    expect(mocks.createSignedUrls).toHaveBeenCalledWith(['u-me/b.jpg', 'u-me/a.jpg'], 3600)
    expect(calls).toContainEqual(['eq', ['user_id', 'u-me']])
    expect(photos.map((photo) => [photo.id, photo.url])).toEqual([
      ['p2', 'https://signed.example.test/b'],
      ['p1', null],
    ])
  })

  it('shows photos without links, not an error, when linking fails', async () => {
    queue(ok([{ id: 'p1', week_start: '2026-11-30', path: 'u-me/a.jpg' }]))
    mocks.createSignedUrls.mockResolvedValue(failed({ message: 'storage down' }))
    const photos = await supabaseProgressService.listPhotos('u-me')
    expect(photos[0]?.url).toBeNull()
  })

  it('resizes, uploads under the caller’s own folder, then saves the row', async () => {
    const prepared = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
    mocks.resizePhoto.mockResolvedValue(prepared)
    mocks.upload.mockResolvedValue(ok({}))
    const { calls } = queue(ok({ id: 'p9', week_start: '2026-12-14', path: 'ignored' }))
    mocks.createSignedUrls.mockImplementation((paths) =>
      Promise.resolve(
        ok(paths.map((path) => ({ path, signedUrl: `https://signed.example.test/${path}` }))),
      ),
    )

    const photo = await supabaseProgressService.addPhoto(
      'u-me',
      new File(['raw'], 'raw.jpg', { type: 'image/jpeg' }),
    )

    const path = mocks.upload.mock.calls[0]?.[0] ?? ''
    expect(path).toMatch(/^u-me\/[0-9a-f-]+\.jpg$/)
    expect(mocks.upload.mock.calls[0]?.[2]).toEqual({ contentType: 'image/jpeg', upsert: false })
    expect(calls).toContainEqual(['insert', [{ user_id: 'u-me', path }]])
    expect(photo.id).toBe('p9')
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  it('refuses a file that is not a photo before it uploads anything', async () => {
    await expect(
      supabaseProgressService.addPhoto(
        'u-me',
        new File(['x'], 'a.pdf', { type: 'application/pdf' }),
      ),
    ).rejects.toMatchObject({ code: 'validation' })
    expect(mocks.upload).not.toHaveBeenCalled()
  })

  it('shows a fixed message when the upload fails', async () => {
    mocks.resizePhoto.mockResolvedValue(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    mocks.upload.mockResolvedValue(failed({ message: 'bucket policy detail' }))
    const error = await supabaseProgressService
      .addPhoto('u-me', new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
      .catch((caught: unknown) => caught)
    expect((error as AppError).message).toBe(PHOTO_UPLOAD_FAILED)
    expect(mocks.remove).toHaveBeenCalledTimes(1)
  })

  it('says a week already has its photo, and clears the file it uploaded', async () => {
    mocks.resizePhoto.mockResolvedValue(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    mocks.upload.mockResolvedValue(ok({}))
    queue(failed({ code: '23505', message: 'duplicate key value' }))
    const error = await supabaseProgressService
      .addPhoto('u-me', new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
      .catch((caught: unknown) => caught)
    expect((error as AppError).message).toBe(PHOTO_WEEK_TAKEN)
    const uploaded = mocks.upload.mock.calls[0]?.[0]
    expect(mocks.remove).toHaveBeenCalledWith([uploaded])
  })

  it('deletes a photo row by id', async () => {
    const { calls, tables } = queue(ok(null))
    await supabaseProgressService.deletePhoto('p1')
    expect(tables).toEqual(['progress_photos'])
    expect(calls).toContainEqual(['eq', ['id', 'p1']])
  })
})

describe('supabaseProgressService: ratings and export', () => {
  it('maps the received ratings to app names, oldest post first', async () => {
    mocks.rpc.mockResolvedValue(
      ok([
        {
          post_id: 'b',
          posted_at: '2026-12-10T10:00:00Z',
          rated_count: 3,
          avg_face_skin: '7.5',
          avg_hair: 6,
          avg_presentation: 8,
        },
        {
          post_id: 'a',
          posted_at: '2026-12-01T10:00:00Z',
          rated_count: 2,
          avg_face_skin: 5,
          avg_hair: 5,
          avg_presentation: 5,
        },
      ]),
    )
    const ratings = await supabaseProgressService.listReceivedRatings()
    expect(mocks.rpc).toHaveBeenCalledWith('my_received_ratings', { p_limit: 200 })
    expect(ratings.map((rating) => rating.postId)).toEqual(['a', 'b'])
    expect(ratings[1]).toMatchObject({ faceSkin: 7.5, ratedCount: 3 })
  })

  it('exports the server’s own data and reads the check-ins out of it', async () => {
    const payload = {
      exported_at: '2026-12-14T10:00:00Z',
      daily_checkins: [{ day: '2026-12-13', sleep_hours: 7.5, workout: true, steps_k: null }],
    }
    mocks.rpc.mockResolvedValue(ok(payload))
    const exported = await supabaseProgressService.exportMyData()
    expect(mocks.rpc).toHaveBeenCalledWith('export_my_data')
    expect(JSON.parse(exported.json)).toEqual(payload)
    expect(exported.checkins).toEqual([
      { day: '2026-12-13', sleepHours: 7.5, workout: true, stepsK: null },
    ])
    expect(exported.json).not.toMatch(/email/i)
  })

  it('refuses an export that is not shaped as expected', async () => {
    mocks.rpc.mockResolvedValue(ok({ daily_checkins: 'nope' }))
    await expect(supabaseProgressService.exportMyData()).rejects.toBeInstanceOf(AppError)
  })

  it('turns an rpc failure into an app error', async () => {
    mocks.rpc.mockResolvedValue(
      failed({ message: 'permission denied for function export_my_data' }),
    )
    const error = await supabaseProgressService.exportMyData().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).message).not.toContain('permission denied')
  })
})
