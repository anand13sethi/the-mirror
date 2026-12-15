import { toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { Database, Json } from '@/lib/supabase/database.types'
import type { PendingRating, PostRatingSummary, Rater, Scores } from '../types'
import type { RatingsService } from './ratings-service'

/** A score from the database as a plain number, or null when it is missing. */
function toNumber(value: number | null | undefined): number | null {
  return typeof value === 'number' ? value : null
}

/**
 * The raters arrive as a JSON array of { display_name, face_skin, hair, presentation }. Anything
 * that does not have that shape is dropped rather than shown.
 */
function toRaters(value: Json): Rater[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): Rater[] => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return []
    const { display_name, face_skin, hair, presentation } = item
    if (
      typeof display_name !== 'string' ||
      typeof face_skin !== 'number' ||
      typeof hair !== 'number' ||
      typeof presentation !== 'number'
    ) {
      return []
    }
    return [{ displayName: display_name, faceSkin: face_skin, hair, presentation }]
  })
}

type SummaryRow = Database['public']['Functions']['post_ratings_for']['Returns'][number]

/** One database row for a post, as the app's summary. Nothing here carries an email or an id of a rater. */
function toSummary(row: SummaryRow): PostRatingSummary {
  const mine: Scores | null =
    row.my_face_skin === null || row.my_hair === null || row.my_presentation === null
      ? null
      : { faceSkin: row.my_face_skin, hair: row.my_hair, presentation: row.my_presentation }
  return {
    postId: row.post_id,
    ratedCount: row.rated_count,
    memberCount: row.member_count,
    averages: {
      faceSkin: toNumber(row.average_face_skin),
      hair: toNumber(row.average_hair),
      presentation: toNumber(row.average_presentation),
    },
    overall: toNumber(row.overall),
    mine,
    raters: toRaters(row.raters),
  }
}

/**
 * Reads ratings through `post_ratings_for` and writes them through `rate_post`. Pending posts come
 * from `pending_ratings`. None of these selects an email, and none returns a rater's id.
 */
export const supabaseRatingsService: RatingsService = {
  async getSummary({ postId }) {
    try {
      const { data, error } = await getSupabase().rpc('post_ratings_for', {
        p_post_ids: [postId],
      })
      if (error) throw error
      const row = (data ?? [])[0]
      return row ? toSummary(row) : null
    } catch (error) {
      throw toAppError(error)
    }
  },

  async getSummaries({ postIds }) {
    if (postIds.length === 0) return []
    try {
      const { data, error } = await getSupabase().rpc('post_ratings_for', {
        p_post_ids: postIds,
      })
      if (error) throw error
      return (data ?? []).map(toSummary)
    } catch (error) {
      throw toAppError(error)
    }
  },

  async ratePost({ postId, scores }) {
    try {
      const { error } = await getSupabase().rpc('rate_post', {
        p_post: postId,
        p_face_skin: scores.faceSkin,
        p_hair: scores.hair,
        p_presentation: scores.presentation,
      })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listPending({ limit }) {
    try {
      const { data, error } = await getSupabase().rpc('pending_ratings', { p_limit: limit })
      if (error) throw error
      return (data ?? []).map((row): PendingRating => ({
        postId: row.post_id,
        authorName: row.author_name,
        createdAt: row.created_at,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },
}
