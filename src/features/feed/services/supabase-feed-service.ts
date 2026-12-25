import { AppError, toAppError } from '@/lib/errors'
import { getSupabase, type AppSupabaseClient } from '@/lib/supabase/client'
import { freshSignedUrl, rememberSignedUrl } from '@/lib/signed-url-cache'
import { likePattern, normalizeFilters } from '../filters'
import {
  REACTION_EMOJIS,
  RECAP_AWARD_KEYS,
  type CategoryFilter,
  type FeedComment,
  type FeedPost,
  type PollOption,
  type Recap,
  type RecapAward,
  type RecapAwardKey,
  type ReactionSummary,
} from '../types'
import type { FeedService } from './feed-service'

export const FEED_PAGE_SIZE = 20
/**
 * Photo links last an hour, so a link is reused across refetches, reactions and tab switches
 * instead of being signed again (see lib/signed-url-cache.ts).
 */
export const PHOTO_URL_SECONDS = 60 * 60

const PHOTO_BUCKET = 'post-photos'
const UNIQUE_VIOLATION = '23505'
const EDIT_REFUSED = 'The 10 minutes to edit this post are over.'
/**
 * A post with everything a card shows, in one request: the author's name, every reaction with its
 * reactor's name, the number of comments, and a poll's options with their votes. The embeds are read
 * under the same row level security as everything else.
 */
const REACTION_COLUMNS = 'user_id, emoji, reactor:profiles!reactions_user_id_fkey(display_name)'
const POST_COLUMNS = `id, author_id, kind, update_category, showing_off_category, body, photo_path, created_at, edited_at, recap_week, recap_awards, author:profiles!posts_author_id_fkey(display_name), reactions(${REACTION_COLUMNS}), comments(count), poll_options(id, sort_order, label, poll_votes(user_id, voter:profiles!poll_votes_user_id_fkey(display_name)))`
const COMMENT_COLUMNS =
  'id, author_id, body, created_at, author:profiles!comments_author_id_fkey(display_name)'

type ReactionRow = {
  user_id: string
  emoji: string
  reactor: { display_name: string } | null
}

/**
 * One summary per emoji, in a fixed order, so the UI never has to guess what is missing. The names
 * are the other people's; the signed-in person is shown as "You" by the screen.
 */
function summarize(rows: ReactionRow[], userId: string): ReactionSummary[] {
  return REACTION_EMOJIS.map((emoji) => {
    const matching = rows.filter((row) => row.emoji === emoji)
    return {
      emoji,
      count: matching.length,
      mine: matching.some((row) => row.user_id === userId),
      names: matching.flatMap((row) =>
        row.user_id !== userId && row.reactor ? [row.reactor.display_name] : [],
      ),
    }
  })
}

function isAwardKey(value: unknown): value is RecapAwardKey {
  return RECAP_AWARD_KEYS.some((key) => key === value)
}

/** Reads the awards the database stored, dropping anything it does not recognise. */
function parseAwards(value: unknown): RecapAward[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry: unknown): RecapAward[] => {
    if (typeof entry !== 'object' || entry === null) return []
    const { award, value: amount, winners } = entry as Record<string, unknown>
    if (!isAwardKey(award) || typeof amount !== 'number' || !Array.isArray(winners)) return []
    return [
      {
        award,
        value: amount,
        winners: winners.flatMap((winner: unknown) => {
          if (typeof winner !== 'object' || winner === null) return []
          const { name, post_id: postId } = winner as Record<string, unknown>
          if (typeof name !== 'string') return []
          return [{ name, postId: typeof postId === 'string' ? postId : null }]
        }),
      },
    ]
  })
}

/**
 * One request signs every photo that is not already cached. Returns the links that came back, keyed
 * by path; a path missing from the map could not be signed. Throws when the request itself fails.
 */
async function signBatch(supabase: AppSupabaseClient, paths: string[]) {
  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls(paths, PHOTO_URL_SECONDS)
  if (error) throw error
  const signed = new Map<string, string>()
  for (const item of data ?? []) {
    if (!item.error && item.signedUrl && item.path) signed.set(item.path, item.signedUrl)
  }
  return signed
}

/**
 * The photo links for one page, keyed by path. A cached link that is still fresh is reused. The rest
 * are signed in one request; a failed request is tried once more, because a short network blip is
 * the usual cause. A photo that still cannot be signed is absent (the card then says so), so it
 * cannot fail the whole page.
 */
async function photoUrlsFor(
  supabase: AppSupabaseClient,
  userId: string,
  paths: string[],
): Promise<Map<string, string>> {
  const now = Date.now()
  const urls = new Map<string, string>()
  const missing: string[] = []
  for (const path of new Set(paths)) {
    const fresh = freshSignedUrl(userId, path, now)
    if (fresh) urls.set(path, fresh)
    else missing.push(path)
  }
  if (missing.length === 0) return urls

  let signed: Map<string, string> | null = null
  for (let attempt = 0; attempt < 2 && signed === null; attempt += 1) {
    try {
      signed = await signBatch(supabase, missing)
    } catch {
      signed = null
    }
  }
  // Counted from before the request. The server signs later than that, so this is never too late.
  const expiresAt = now + PHOTO_URL_SECONDS * 1000
  for (const path of missing) {
    const url = signed?.get(path)
    if (!url) continue
    urls.set(path, url)
    rememberSignedUrl(userId, path, url, expiresAt)
  }
  return urls
}

type PostRow = {
  id: string
  author_id: string | null
  kind: FeedPost['kind']
  update_category: FeedPost['updateCategory']
  showing_off_category: FeedPost['showingOffCategory']
  body: string
  photo_path: string | null
  created_at: string
  edited_at: string | null
  recap_week: string | null
  recap_awards: unknown
  author: { display_name: string } | null
  reactions: ReactionRow[]
  comments: { count: number }[]
  poll_options: {
    id: string
    sort_order: number
    label: string
    poll_votes: { user_id: string; voter: { display_name: string } | null }[]
  }[]
}

function pollOf(row: PostRow): PollOption[] | null {
  if (row.kind !== 'poll') return null
  return [...row.poll_options]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((option) => ({
      id: option.id,
      label: option.label,
      voters: option.poll_votes.map((vote) => ({
        userId: vote.user_id,
        name: vote.voter?.display_name ?? null,
      })),
    }))
}

function recapOf(row: PostRow): Recap | null {
  if (row.kind !== 'recap' || !row.recap_week) return null
  return { week: row.recap_week, awards: parseAwards(row.recap_awards) }
}

function toPost(row: PostRow, userId: string, photoUrls: Map<string, string>): FeedPost {
  return {
    id: row.id,
    kind: row.kind,
    authorId: row.author_id,
    authorName: row.author?.display_name ?? null,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    updateCategory: row.update_category,
    showingOffCategory: row.showing_off_category,
    body: row.body,
    photoUrl: row.photo_path ? (photoUrls.get(row.photo_path) ?? null) : null,
    photoPath: row.photo_path,
    reactions: summarize(row.reactions, userId),
    commentCount: row.comments[0]?.count ?? 0,
    poll: pollOf(row),
    recap: recapOf(row),
  }
}

/** The category narrows `kind`, or one of the two category columns. */
function categoryColumn(category: CategoryFilter): [column: string, value: string] {
  switch (category.type) {
    case 'update':
      return ['update_category', category.category]
    case 'showing_off':
      return ['showing_off_category', category.category]
    default:
      return ['kind', category.type]
  }
}

/**
 * Reads the feed through the posts table. A page is one request for the posts, with their authors,
 * reactions, comment counts and polls embedded, plus one request to sign the photos that are not
 * already signed. Nothing here selects an email.
 */
export const supabaseFeedService: FeedService = {
  async listPosts({ userId, filters, cursor }) {
    try {
      const supabase = getSupabase()
      const { category, authorId, search } = normalizeFilters(filters)
      let query = supabase.from('posts').select(POST_COLUMNS)
      if (category) {
        const [column, value] = categoryColumn(category)
        query = query.eq(column as 'kind', value as FeedPost['kind'])
      }
      if (authorId) query = query.eq('author_id', authorId)
      if (search) query = query.ilike('body', likePattern(search))
      // "Older than the last post seen", on (created_at, id): a post added or deleted meanwhile
      // moves nothing, and the index posts_feed_idx serves the whole filter.
      if (cursor) {
        query = query.or(
          `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
        )
      }
      // One extra row tells us whether another page exists without a count query.
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(FEED_PAGE_SIZE + 1)
      if (error) throw error

      const rows = (data ?? []) as unknown as PostRow[]
      const shown = rows.slice(0, FEED_PAGE_SIZE)
      const photoPaths = shown.flatMap((row) => (row.photo_path ? [row.photo_path] : []))
      const photoUrls = await photoUrlsFor(supabase, userId, photoPaths)
      return {
        posts: shown.map((row) => toPost(row, userId, photoUrls)),
        hasMore: rows.length > FEED_PAGE_SIZE,
      }
    } catch (error) {
      throw toAppError(error)
    }
  },

  async getPost({ userId, postId }) {
    try {
      const supabase = getSupabase()
      const { data, error } = await supabase
        .from('posts')
        .select(POST_COLUMNS)
        .eq('id', postId)
        .maybeSingle()
      if (error) throw error
      // A deleted post and one the database hides look the same, which is the point.
      if (!data) throw new AppError('not_found')
      const row = data as unknown as PostRow
      const photoUrls = await photoUrlsFor(supabase, userId, row.photo_path ? [row.photo_path] : [])
      return toPost(row, userId, photoUrls)
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listReactions({ userId, postIds }) {
    try {
      const result: Record<string, ReactionSummary[]> = {}
      if (postIds.length === 0) return result
      const { data, error } = await getSupabase()
        .from('reactions')
        .select(`post_id, ${REACTION_COLUMNS}`)
        .in('post_id', postIds)
      if (error) throw error
      const rows = (data ?? []) as unknown as (ReactionRow & { post_id: string })[]
      for (const postId of postIds) {
        result[postId] = summarize(
          rows.filter((row) => row.post_id === postId),
          userId,
        )
      }
      return result
    } catch (error) {
      throw toAppError(error)
    }
  },

  async setReaction({ userId, postId, emoji, on }) {
    try {
      const supabase = getSupabase()
      if (on) {
        const { error } = await supabase
          .from('reactions')
          .insert({ post_id: postId, user_id: userId, emoji })
        // Already reacted (a second tab, or a repeated tap): the reaction is there, as asked.
        if (error && error.code !== UNIQUE_VIOLATION) throw error
      } else {
        const { error } = await supabase
          .from('reactions')
          .delete()
          .match({ post_id: postId, user_id: userId, emoji })
        if (error) throw error
      }
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listComments({ postId }) {
    try {
      const { data, error } = await getSupabase()
        .from('comments')
        .select(COMMENT_COLUMNS)
        .eq('post_id', postId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
      if (error) throw error
      return (data ?? []).map((row): FeedComment => ({
        id: row.id,
        authorId: row.author_id,
        authorName: row.author?.display_name ?? null,
        body: row.body,
        createdAt: row.created_at,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async addComment({ userId, postId, body, mentionIds }) {
    try {
      const { error } = await getSupabase()
        .from('comments')
        .insert({
          post_id: postId,
          author_id: userId,
          body,
          // Left out when nobody was named, so a comment never depends on the column being there.
          ...(mentionIds.length > 0 ? { mention_ids: mentionIds } : {}),
        })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async deleteComment({ commentId }) {
    try {
      const { data, error } = await getSupabase()
        .from('comments')
        .delete()
        .eq('id', commentId)
        .select('id')
      if (error) throw error
      // Row level security makes a refused delete look like a missing row.
      if ((data ?? []).length === 0) throw new AppError('not_found')
    } catch (error) {
      throw toAppError(error)
    }
  },

  async deletePost({ postId }) {
    try {
      const { data, error } = await getSupabase()
        .from('posts')
        .delete()
        .eq('id', postId)
        .select('id')
      if (error) throw error
      // Row level security makes a refused delete look like a missing row, so say "not found".
      // The photo is queued for removal by a database trigger, and the nightly cleanup removes it.
      if ((data ?? []).length === 0) throw new AppError('not_found')
    } catch (error) {
      throw toAppError(error)
    }
  },

  async editPost({ postId, body }) {
    try {
      const { data, error } = await getSupabase()
        .from('posts')
        .update({ body })
        .eq('id', postId)
        .select('body, edited_at')
      if (error) throw error
      const row = data?.[0]
      // Not the author, not an editable kind, or past the 10 minutes: the update matches no row.
      if (!row) throw new AppError('forbidden', { message: EDIT_REFUSED })
      return { body: row.body, editedAt: row.edited_at ?? new Date().toISOString() }
    } catch (error) {
      throw toAppError(error)
    }
  },

  async votePoll({ optionId }) {
    try {
      const { error } = await getSupabase().rpc('vote_in_poll', { p_option: optionId })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async signPhoto({ userId, path }) {
    try {
      const supabase = getSupabase()
      const { data, error } = await supabase.storage
        .from(PHOTO_BUCKET)
        .createSignedUrl(path, PHOTO_URL_SECONDS)
      if (error || !data?.signedUrl) return null
      rememberSignedUrl(userId, path, data.signedUrl, Date.now() + PHOTO_URL_SECONDS * 1000)
      return data.signedUrl
    } catch {
      return null
    }
  },
}
