import { AppError } from '@/lib/errors'
import type { FeedService } from './feed-service'

const unconfigured = () => Promise.reject(new AppError('unconfigured'))

/** Used when Supabase is not configured. The feed does not call it; this is a backstop. */
export const unconfiguredFeedService: FeedService = {
  listPosts: unconfigured,
  getPost: unconfigured,
  listReactions: unconfigured,
  setReaction: unconfigured,
  listComments: unconfigured,
  addComment: unconfigured,
  deleteComment: unconfigured,
  deletePost: unconfigured,
  editPost: unconfigured,
  votePoll: unconfigured,
  signPhoto: unconfigured,
}
