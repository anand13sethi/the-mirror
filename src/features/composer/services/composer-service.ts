import type { NewPoll, NewPost } from '../types'

/**
 * The seam between the composer and the database. Implementations throw `AppError` with user-safe
 * messages. The database decides whether the post may be made; the composer only asks.
 */
export type ComposerService = {
  /**
   * Uploads the photo first (if there is one), then inserts the post. If the insert fails, the
   * uploaded photo is removed again.
   */
  createPost(post: NewPost): Promise<void>
  /** Makes a poll: a question and two to four options. Members only; the database checks the limits. */
  createPoll(poll: NewPoll): Promise<void>
}
