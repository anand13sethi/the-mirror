import { vi } from 'vitest'
import type { PendingRating, PostRatingSummary, RatingsService } from '@/features/ratings'

type Data = {
  /** Summaries by post id. A post with none answers with nobody having rated it. */
  summaries?: Record<string, PostRatingSummary>
  pending?: PendingRating[]
}

/** The summary of a post nobody has rated: zero counts, no averages, no raters. */
export function emptyRatingSummary(postId: string, memberCount = 3): PostRatingSummary {
  return {
    postId,
    ratedCount: 0,
    memberCount,
    averages: { faceSkin: null, hair: null, presentation: null },
    overall: null,
    mine: null,
    raters: [],
  }
}

/** A controllable RatingsService for tests. It answers with the given data; every call is a spy. */
export function fakeRatingsService({ summaries = {}, pending = [] }: Data = {}) {
  return {
    getSummary: vi.fn<RatingsService['getSummary']>(({ postId }) =>
      Promise.resolve(summaries[postId] ?? emptyRatingSummary(postId)),
    ),
    getSummaries: vi.fn<RatingsService['getSummaries']>(({ postIds }) =>
      Promise.resolve(postIds.map((postId) => summaries[postId] ?? emptyRatingSummary(postId))),
    ),
    ratePost: vi.fn<RatingsService['ratePost']>(() => Promise.resolve()),
    listPending: vi.fn<RatingsService['listPending']>(() => Promise.resolve(pending)),
  }
}
