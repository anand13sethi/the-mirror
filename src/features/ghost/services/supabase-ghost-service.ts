import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { AdminActionKind, PostKind } from '../types'
import type { GhostService } from './ghost-service'

export const RECENT_POSTS_LIMIT = 20

const PHOTO_BUCKET = 'post-photos'
/** How long a thumbnail link in the console stays good. The list is read again on every visit. */
const THUMBNAIL_SECONDS = 3600
export const ACTION_LOG_LIMIT = 30

const ACTIONS: readonly AdminActionKind[] = ['admit', 'remove', 'delete_post', 'publish_report']

function toAction(value: string): AdminActionKind | null {
  return ACTIONS.find((action) => action === value) ?? null
}

function toKind(value: string): PostKind {
  return value === 'showing_off' || value === 'checkin' ? value : 'update'
}

/** Signed links by path. A photo that cannot be signed just shows no thumbnail. */
async function signThumbnails(paths: string[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>()
  if (paths.length === 0) return urls
  try {
    const { data } = await getSupabase()
      .storage.from(PHOTO_BUCKET)
      .createSignedUrls(paths, THUMBNAIL_SECONDS)
    for (const entry of data ?? []) {
      if (!entry.error && entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl)
    }
  } catch {
    // The console is still useful without pictures.
  }
  return urls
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
        .select(
          'id, kind, created_at, body, photo_path, author:profiles!posts_author_id_fkey(display_name)',
        )
        .order('created_at', { ascending: false })
        .limit(RECENT_POSTS_LIMIT)
      if (error) throw error
      const rows = data ?? []
      const urls = await signThumbnails(
        rows.flatMap((row) => (row.photo_path ? [row.photo_path] : [])),
      )
      return rows.map((row) => ({
        id: row.id,
        authorName: row.author?.display_name ?? 'Member',
        kind: toKind(row.kind),
        createdAt: row.created_at,
        body: row.body ?? '',
        photoUrl: (row.photo_path && urls.get(row.photo_path)) || null,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listOverview() {
    try {
      const { data, error } = await getSupabase().rpc('ghost_member_overview')
      if (error) throw error
      return (data ?? []).map((row) => ({
        userId: row.user_id,
        displayName: row.display_name,
        lastPostAt: row.last_post_at,
        lastCheckinDay: row.last_checkin_day,
        checkinDays14: row.checkin_days_14,
        notificationsOn: row.notifications_on,
        pushEnabled: row.push_enabled,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listMissedWeeks() {
    try {
      const { data, error } = await getSupabase().rpc('ghost_missed_report_weeks')
      if (error) throw error
      return data ?? []
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listActions() {
    try {
      const { data, error } = await getSupabase()
        .from('admin_actions')
        .select(
          'id, action, target, created_at, actor:profiles!admin_actions_actor_id_fkey(display_name)',
        )
        .order('created_at', { ascending: false })
        .limit(ACTION_LOG_LIMIT)
      if (error) throw error
      return (data ?? []).flatMap((row) => {
        const action = toAction(row.action)
        return action
          ? [
              {
                id: row.id,
                action,
                target: row.target,
                createdAt: row.created_at,
                actorName: row.actor?.display_name ?? null,
              },
            ]
          : []
      })
    } catch (error) {
      throw toAppError(error)
    }
  },

  async publishMissedReport(week) {
    try {
      const { data, error } = await getSupabase().rpc('admin_publish_missed_report', {
        p_week: week,
      })
      if (error) throw error
      return data === true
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
