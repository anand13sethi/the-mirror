import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { supabaseRatingsService } from './supabase-ratings-service'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({ getSupabase: () => ({ rpc }) }))

const ok = (data: unknown = null) => Promise.resolve({ data, error: null })

const SUMMARY_ROW = {
  post_id: 'p1',
  rated_count: 2,
  member_count: 3,
  average_face_skin: 3,
  average_hair: 4,
  average_presentation: 4.5,
  overall: 3.8,
  my_face_skin: 4,
  my_hair: 3,
  my_presentation: 5,
  raters: [
    { display_name: 'Bob', face_skin: 4, hair: 3, presentation: 5 },
    { display_name: 'Cara', face_skin: 2, hair: 5, presentation: 4 },
  ],
}

beforeEach(() => {
  vi.resetAllMocks()
})

describe('supabaseRatingsService', () => {
  it('maps a summary row, with the caller’s own scores and the raters by name', async () => {
    rpc.mockReturnValue(ok([SUMMARY_ROW]))
    expect(await supabaseRatingsService.getSummary({ postId: 'p1' })).toEqual({
      postId: 'p1',
      ratedCount: 2,
      memberCount: 3,
      averages: { faceSkin: 3, hair: 4, presentation: 4.5 },
      overall: 3.8,
      mine: { faceSkin: 4, hair: 3, presentation: 5 },
      raters: [
        { displayName: 'Bob', faceSkin: 4, hair: 3, presentation: 5 },
        { displayName: 'Cara', faceSkin: 2, hair: 5, presentation: 4 },
      ],
    })
    expect(rpc).toHaveBeenCalledWith('post_ratings_for', { p_post_ids: ['p1'] })
  })

  it('maps nulls for a post nobody has rated, and returns null when the post is not there', async () => {
    rpc.mockReturnValueOnce(
      ok([
        {
          ...SUMMARY_ROW,
          rated_count: 0,
          average_face_skin: null,
          average_hair: null,
          average_presentation: null,
          overall: null,
          my_face_skin: null,
          my_hair: null,
          my_presentation: null,
          raters: [],
        },
      ]),
    )
    expect(await supabaseRatingsService.getSummary({ postId: 'p1' })).toMatchObject({
      ratedCount: 0,
      averages: { faceSkin: null, hair: null, presentation: null },
      overall: null,
      mine: null,
      raters: [],
    })
    rpc.mockReturnValueOnce(ok([]))
    expect(await supabaseRatingsService.getSummary({ postId: 'missing' })).toBeNull()
  })

  it('drops any rater entry that does not have the expected shape', async () => {
    rpc.mockReturnValue(
      ok([
        {
          ...SUMMARY_ROW,
          raters: [
            { display_name: 'Bob', face_skin: 4, hair: 3, presentation: 5 },
            { display_name: 'Broken', face_skin: 'four', hair: 3, presentation: 5 },
            'not an object',
            null,
          ],
        },
      ]),
    )
    const summary = await supabaseRatingsService.getSummary({ postId: 'p1' })
    expect(summary?.raters).toEqual([{ displayName: 'Bob', faceSkin: 4, hair: 3, presentation: 5 }])
  })

  it('sends a rating with the three scores', async () => {
    rpc.mockReturnValue(ok(null))
    await supabaseRatingsService.ratePost({
      postId: 'p1',
      scores: { faceSkin: 2, hair: 4, presentation: 5 },
    })
    expect(rpc).toHaveBeenCalledWith('rate_post', {
      p_post: 'p1',
      p_face_skin: 2,
      p_hair: 4,
      p_presentation: 5,
    })
  })

  it('lists pending posts with the author and the time', async () => {
    rpc.mockReturnValue(
      ok([{ post_id: 'p2', author_name: 'Alice', created_at: '2026-12-15T10:00:00Z' }]),
    )
    expect(await supabaseRatingsService.listPending({ limit: 5 })).toEqual([
      { postId: 'p2', authorName: 'Alice', createdAt: '2026-12-15T10:00:00Z' },
    ])
    expect(rpc).toHaveBeenCalledWith('pending_ratings', { p_limit: 5 })
  })

  it('throws an AppError with safe copy, never the server text', async () => {
    rpc.mockReturnValue(
      Promise.resolve({ data: null, error: { message: 'secret detail', code: '42501' } }),
    )
    const failure = await supabaseRatingsService
      .ratePost({ postId: 'p1', scores: { faceSkin: 1, hair: 1, presentation: 1 } })
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('secret')
  })
})

describe('supabaseRatingsService.getSummaries', () => {
  it('reads every post in one call and maps each row', async () => {
    rpc.mockReturnValueOnce(
      ok([SUMMARY_ROW, { ...SUMMARY_ROW, post_id: 'p2', rated_count: 0, raters: [] }]),
    )
    const summaries = await supabaseRatingsService.getSummaries({ postIds: ['p1', 'p2'] })
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('post_ratings_for', { p_post_ids: ['p1', 'p2'] })
    expect(summaries.map((summary) => summary.postId)).toEqual(['p1', 'p2'])
    expect(summaries[0]).toMatchObject({
      ratedCount: 2,
      mine: { faceSkin: 4, hair: 3, presentation: 5 },
    })
    expect(summaries[1]).toMatchObject({ ratedCount: 0, raters: [] })
  })

  it('does not call the database for an empty list', async () => {
    expect(await supabaseRatingsService.getSummaries({ postIds: [] })).toEqual([])
    expect(rpc).not.toHaveBeenCalled()
  })

  it('turns a failed read into a safe app error', async () => {
    rpc.mockReturnValueOnce(Promise.resolve({ data: null, error: new Error('db down') }))
    await expect(supabaseRatingsService.getSummaries({ postIds: ['p1'] })).rejects.toBeInstanceOf(
      AppError,
    )
  })
})
