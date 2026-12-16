import { AppError, toAppError } from '@/lib/errors'
import { getSupabase, type AppSupabaseClient } from '@/lib/supabase/client'
import { freshSignedUrl, rememberSignedUrl } from '@/lib/signed-url-cache'
import { REACTION_EMOJIS, type FeedComment, type FeedPost, type ReactionSummary } from '../types'
import type { FeedService } from './feed-service'

export const FEED_PAGE_SIZE = 20
/**
 * Photo links last an hour, so a link is reused across refetches, reactions and tab switches
 * instead of being signed again (see lib/signed-url-cache.ts).
 */
export const PHOTO_URL_SECONDS = 60 * 60

const PHOTO_BUCKET = 'post-photos'
const UNIQUE_VIOLATION = '23505'
const POST_COLUMNS =
  'id, author_id, kind, update_category, showing_off_category, body, photo_path, created_at, author:profiles!posts_author_id_fkey(display_name)'
const COMMENT_COLUMNS =
  'id, author_id, body, created_at, author:profiles!comments_author_id_fkey(display_name)'

/** One summary per emoji, in a fixed order, so the UI never has to guess what is missing. */
function summarize(
  postId: string,
  reactions: { post_id: string; user_id: string; emoji: string }[],
  userId: string,
): ReactionSummary[] {
  return REACTION_EMOJIS.map((emoji) => {
    const matching = reactions.filter((row) => row.post_id === postId && row.emoji === emoji)
    return {
      emoji,
      count: matching.length,
      mine: matching.some((row) => row.user_id === userId),
    }
  })
}

async function loadReactions(supabase: AppSupabaseClient, postIds: string[]) {
  if (postIds.length === 0) return []
  const { data, error } = await supabase
    .from('reactions')
    .select('post_id, user_id, emoji')
    .in('post_id', postIds)
  if (error) throw error
  return data
}

async function loadCommentCounts(supabase: AppSupabaseClient, postIds: string[]) {
  if (postIds.length === 0) return []
  const { data, error } = await supabase.from('comments').select('post_id').in('post_id', postIds)
  if (error) throw error
  return data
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

/**
 * Reads the feed through the posts table and its author's display name. Reactions and comment
 * counts come from two more reads for the same posts. Nothing here selects an email.
 */
export const supabaseFeedService: FeedService = {
  async listPosts({ userId, offset }) {
    try {
      const supabase = getSupabase()
      // One extra row tells us whether another page exists without a count query.
      const { data, error } = await supabase
        .from('posts')
        .select(POST_COLUMNS)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .range(offset, offset + FEED_PAGE_SIZE)
      if (error) throw error

      const rows = data ?? []
      const shown = rows.slice(0, FEED_PAGE_SIZE)
      const ids = shown.map((row) => row.id)
      const photoPaths = shown.flatMap((row) => (row.photo_path ? [row.photo_path] : []))
      // The three follow-up reads only need the posts, so they run together, not one after another.
      const [reactions, commentRows, photoUrls] = await Promise.all([
        loadReactions(supabase, ids),
        loadCommentCounts(supabase, ids),
        photoUrlsFor(supabase, userId, photoPaths),
      ])

      const posts: FeedPost[] = shown.map((row) => ({
        id: row.id,
        kind: row.kind,
        authorId: row.author_id,
        authorName: row.author?.display_name ?? null,
        createdAt: row.created_at,
        updateCategory: row.update_category,
        showingOffCategory: row.showing_off_category,
        body: row.body,
        photoUrl: row.photo_path ? (photoUrls.get(row.photo_path) ?? null) : null,
        photoPath: row.photo_path,
        reactions: summarize(row.id, reactions, userId),
        commentCount: commentRows.filter((comment) => comment.post_id === row.id).length,
      }))
      return { posts, hasMore: rows.length > FEED_PAGE_SIZE }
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

  async addComment({ userId, postId, body }) {
    try {
      const { error } = await getSupabase()
        .from('comments')
        .insert({ post_id: postId, author_id: userId, body })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async deletePost({ postId, photoPath }) {
    try {
      const supabase = getSupabase()
      const { data, error } = await supabase.from('posts').delete().eq('id', postId).select('id')
      if (error) throw error
      // Row level security makes a refused delete look like a missing row, so say "not found".
      if ((data ?? []).length === 0) throw new AppError('not_found')
      if (photoPath) {
        try {
          await supabase.storage.from(PHOTO_BUCKET).remove([photoPath])
        } catch {
          // The post is already gone. A photo left behind is private and can be cleared later.
        }
      }
    } catch (error) {
      throw toAppError(error)
    }
  },
}
