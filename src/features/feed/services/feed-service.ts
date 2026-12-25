import type {
  FeedComment,
  FeedCursor,
  FeedFilters,
  FeedPage,
  FeedPost,
  ReactionEmoji,
  ReactionSummary,
} from '../types'

/**
 * The seam between the feed and the database. Implementations throw `AppError` with user-safe
 * messages. Row level security decides who may read, react, comment, vote, edit and delete; these
 * calls just ask. Every call that writes names the signed-in person where the database checks it.
 */
export type FeedService = {
  /**
   * One page of posts, newest first, just older than `cursor` (the first page when it is null),
   * narrowed by `filters`. Each post comes with its reactions (names included), comment count, poll
   * and photo link, so a page is one request to the database and one to storage. Members and the
   * Ghost only.
   */
  listPosts(input: {
    userId: string
    filters: FeedFilters
    cursor: FeedCursor | null
  }): Promise<FeedPage>
  /** One post by id, as it appears in a page. Throws `not_found` when it was deleted or never existed. */
  getPost(input: { userId: string; postId: string }): Promise<FeedPost>
  /** The reactions of these posts only, keyed by post id. A post with none still has all six entries. */
  listReactions(input: {
    userId: string
    postIds: string[]
  }): Promise<Record<string, ReactionSummary[]>>
  /** Adds (`on`) or removes the signed-in person's reaction. Adding a reaction twice is harmless. */
  setReaction(input: {
    userId: string
    postId: string
    emoji: ReactionEmoji
    on: boolean
  }): Promise<void>
  /** Comments on one post, oldest first. */
  listComments(input: { postId: string }): Promise<FeedComment[]>
  /**
   * Adds a comment. The body is already trimmed and checked for length. `mentionIds` are the members
   * named with @; the database tells them (an empty list sends none).
   */
  addComment(input: {
    userId: string
    postId: string
    body: string
    mentionIds: string[]
  }): Promise<void>
  /** Deletes a comment (the database allows only its author, or the Ghost). */
  deleteComment(input: { commentId: string }): Promise<void>
  /** Deletes a post (the database allows only the author, or the Ghost). Its photo is removed by the nightly cleanup. */
  deletePost(input: { postId: string }): Promise<void>
  /** Changes the text of the signed-in person's own post. The database allows it for 10 minutes. */
  editPost(input: { postId: string; body: string }): Promise<{ body: string; editedAt: string }>
  /** Gives, or changes, the signed-in member's vote in a poll. */
  votePoll(input: { optionId: string }): Promise<void>
  /** A new link for one photo, ignoring any remembered one. Null when it cannot be signed. */
  signPhoto(input: { userId: string; path: string }): Promise<string | null>
}
