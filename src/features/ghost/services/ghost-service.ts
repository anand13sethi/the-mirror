import type {
  AdminActionEntry,
  GhostMember,
  GhostWaitingAccount,
  MemberActivity,
  RecentPost,
} from '../types'

/**
 * The seam between the Ghost's console and the database. Implementations throw `AppError` with
 * user-safe messages. Row level security lets the Ghost (an admin) read the group and makes the
 * changes; the database decides what is allowed, and these calls only ask.
 */
export type GhostService = {
  /** Every current member, oldest first. */
  listMembers(): Promise<GhostMember[]>
  /** Accounts that are waiting for approval. */
  listWaiting(): Promise<GhostWaitingAccount[]>
  /** The most recent posts, newest first. */
  listRecentPosts(): Promise<RecentPost[]>
  /** Per member: last post, last check-in, 14-day check-in count, and whether notifications are set up. */
  listOverview(): Promise<MemberActivity[]>
  /** Mondays (YYYY-MM-DD) of finished weeks that have no published report, newest first. */
  listMissedWeeks(): Promise<string[]>
  /** The latest admin actions, newest first. */
  listActions(): Promise<AdminActionEntry[]>
  /** Admits a waiting account directly. */
  admit(userId: string): Promise<void>
  /** Removes a member from the group. */
  remove(userId: string): Promise<void>
  /** Deletes any post. */
  deletePost(postId: string): Promise<void>
  /** Publishes the report of a missed week. Resolves false when that week already had one. */
  publishMissedReport(week: string): Promise<boolean>
}
