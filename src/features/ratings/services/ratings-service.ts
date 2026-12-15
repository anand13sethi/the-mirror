import type { PendingRating, PostRatingSummary, Scores } from '../types'

/**
 * The seam between the ratings and the database. Implementations throw `AppError` with user-safe
 * messages. Row level security and the database functions decide who may rate and read; these
 * calls only ask. Ratings are attributed, so every summary names the raters, never their emails.
 */
export type RatingsService = {
  /** One Showing Off post's ratings. Members and the Ghost read. Null if the post is not one. */
  getSummary(input: { postId: string }): Promise<PostRatingSummary | null>
  /**
   * The ratings of several posts in one read, for a page of the feed. A post that is not a Showing
   * Off post is left out of the answer.
   */
  getSummaries(input: { postIds: string[] }): Promise<PostRatingSummary[]>
  /** Gives, or changes, the signed-in member's own rating of a post. Never the author's own. */
  ratePost(input: { postId: string; scores: Scores }): Promise<void>
  /** Showing Off posts the signed-in member should rate, newest first. Members only. */
  listPending(input: { limit: number }): Promise<PendingRating[]>
}
