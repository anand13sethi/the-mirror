import type { NotificationKind } from './types'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The page a notification opens, from the bell and from the phone alike. The Edge Function has the same
 * table in supabase/functions/send-push/message.ts (`pathFor`); supabase/tests/notification-path.test.mjs
 * fails when they drift. Documented in docs/features/notifications.md.
 */
export function notificationPath(kind: NotificationKind, subjectId: string | null): string {
  switch (kind) {
    case 'reaction':
    case 'comment':
    case 'rating':
    case 'post':
    case 'thread_reply':
    case 'mention':
      return subjectId !== null && UUID.test(subjectId) ? `/post/${subjectId}` : '/home'
    case 'checkin_reminder':
    case 'streak_risk':
    case 'comeback':
    case 'poke':
      return '/home?checkin=1'
    case 'weigh_in_reminder':
      return '/progress?weighin=1'
    case 'proposal':
    case 'decision':
      return '/profile?circle=1'
    case 'weekly_report':
      return '/home?report=1'
  }
}
