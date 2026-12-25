import type { InfiniteData } from '@tanstack/react-query'
import { mapPost } from './post-cache'
import type { FeedPage, FeedPost, ReactionEmoji } from './types'

/**
 * One reaction shown straight away, before the server has answered: the count of that emoji moves
 * by one and the signed-in person's mark follows. Other people's names are theirs to change, so
 * they stay as they were. A reaction already in the asked state is left alone.
 */
export function reactedPost(post: FeedPost, emoji: ReactionEmoji, on: boolean): FeedPost {
  return {
    ...post,
    reactions: post.reactions.map((reaction) => {
      if (reaction.emoji !== emoji || reaction.mine === on) return reaction
      return { ...reaction, mine: on, count: Math.max(0, reaction.count + (on ? 1 : -1)) }
    }),
  }
}

/** `reactedPost` applied to one post of a cached feed. Every other post is left as it was. */
export function applyReaction(
  data: InfiniteData<FeedPage> | undefined,
  postId: string,
  emoji: ReactionEmoji,
  on: boolean,
): InfiniteData<FeedPage> | undefined {
  return mapPost(data, postId, (post) => reactedPost(post, emoji, on))
}
