import type { FeedComment, FeedPage, ReactionEmoji } from '../types'

/**
 * The seam between the feed and the database. Implementations throw `AppError` with user-safe
 * messages. Row level security decides who may read, react, comment and delete; these calls just
 * ask. Every call that writes names the signed-in person, and the database checks that it is them.
 */
export type FeedService = {
  /** One page of posts, newest first, after the first `offset` posts. Members and the Ghost only. */
  listPosts(input: { userId: string; offset: number }): Promise<FeedPage>
  /** Adds (`on`) or removes the signed-in person's reaction. Adding a reaction twice is harmless. */
  setReaction(input: {
    userId: string
    postId: string
    emoji: ReactionEmoji
    on: boolean
  }): Promise<void>
  /** Comments on one post, oldest first. */
  listComments(input: { postId: string }): Promise<FeedComment[]>
  /** Adds a comment. The body is already trimmed and checked for length. */
  addComment(input: { userId: string; postId: string; body: string }): Promise<void>
  /** Deletes a post (the database allows only the author, or the Ghost) and then its photo. */
  deletePost(input: { postId: string; photoPath: string | null }): Promise<void>
}
