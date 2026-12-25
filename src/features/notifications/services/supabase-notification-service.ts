import { toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import { DEFAULT_PREFERENCES, isNotificationKind, type Notification } from '../types'
import type { NotificationService } from './notification-service'

/**
 * Every call goes through row level security or a `security definer` function that checks the caller
 * itself. No call selects an email, and no result carries one: the actor is a display name.
 */
export const supabaseNotificationService: NotificationService = {
  async listNotifications() {
    try {
      const { data, error } = await getSupabase().rpc('notification_list')
      if (error) throw error
      const rows: Notification[] = []
      for (const row of data ?? []) {
        // A kind this build does not know is dropped rather than shown with the wrong words.
        if (!isNotificationKind(row.kind)) continue
        rows.push({
          id: row.id,
          kind: row.kind,
          subjectId: row.subject_id,
          actorName: row.actor_name,
          createdAt: row.created_at,
          readAt: row.read_at,
        })
      }
      return rows
    } catch (error) {
      throw toAppError(error)
    }
  },

  async countUnread() {
    try {
      const { count, error } = await getSupabase()
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null)
      if (error) throw error
      return count ?? 0
    } catch (error) {
      throw toAppError(error)
    }
  },

  async markAllRead() {
    try {
      const { error } = await getSupabase().rpc('mark_notifications_read')
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async markRead(ids) {
    if (ids.length === 0) return
    try {
      // Row level security limits this to the caller's own rows, and only read_at can change.
      const { error } = await getSupabase()
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .in('id', ids)
        .is('read_at', null)
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async getPreferences(userId) {
    try {
      const { data, error } = await getSupabase()
        .from('notification_preferences')
        .select('activity, nudges')
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw error
      // No row yet means the defaults (both on), exactly as the database treats it.
      if (!data) return DEFAULT_PREFERENCES
      return { activity: data.activity, nudges: data.nudges }
    } catch (error) {
      throw toAppError(error)
    }
  },

  async savePreferences(userId, preferences) {
    try {
      // One row per member: the first save creates it, later saves change it.
      const { error } = await getSupabase().from('notification_preferences').upsert(
        {
          user_id: userId,
          activity: preferences.activity,
          nudges: preferences.nudges,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      )
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },
}
