import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { PostKind } from '../types'
import type { GhostService } from './ghost-service'

export const RECENT_POSTS_LIMIT = 20

const PHOTO_BUCKET = 'post-photos'

function toKind(value: string): PostKind {
  return value === 'showing_off' || value === 'checkin' ? value : 'update'
}

/**
 * Every call goes through the database's own rules: the Ghost reads the group through admin row
 * level security, and changes go through the admin functions (or a delete the admin policy allows).
 * No call selects an email, and no result carries one.
 */
export const supabaseGhostService: GhostService = {
  async listMembers() {
    try {
      const { data, error } = await getSupabase()
        .from('memberships')
        .select(
          'user_id, joined_at, member:profiles!memberships_user_id_fkey(display_name), admitter:profiles!memberships_admitted_by_fkey(display_name)',
        )
        .order('joined_at')
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: row.user_id,
        displayName: row.member?.display_name ?? 'Member',
        joinedAt: row.joined_at,
        admittedByName: row.admitter?.display_name ?? null,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listWaiting() {
    try {
      const { data, error } = await getSupabase().rpc('waiting_accounts')
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: row.id,
        displayName: row.display_name,
        signedUpAt: row.created_at,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listRecentPosts() {
    try {
      const { data, error } = await getSupabase()
        .from('posts')
        .select('id, kind, created_at, author:profiles!posts_author_id_fkey(display_name)')
        .order('created_at', { ascending: false })
        .limit(RECENT_POSTS_LIMIT)
      if (error) throw error
      return (data ?? []).map((row) => ({
        id: row.id,
        authorName: row.author?.display_name ?? 'Member',
        kind: toKind(row.kind),
        createdAt: row.created_at,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async admit(userId) {
    try {
      const { error } = await getSupabase().rpc('admin_admit_member', { target: userId })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async remove(userId) {
    try {
      const { error } = await getSupabase().rpc('admin_remove_member', { target: userId })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async deletePost(postId) {
    try {
      const supabase = getSupabase()
      // Read the photo path back from the deleted row, so the photo can be removed too.
      const { data, error } = await supabase
        .from('posts')
        .delete()
        .eq('id', postId)
        .select('photo_path')
      if (error) throw error
      const removed = data ?? []
      if (removed.length === 0) {
        throw new AppError('not_found', { message: 'That post is already gone.' })
      }
      const photoPath = removed[0]?.photo_path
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
