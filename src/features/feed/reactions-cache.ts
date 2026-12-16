import type { InfiniteData } from '@tanstack/react-query'
import type { FeedPage, ReactionEmoji } from './types'

/**
 * Shows a reaction in the cached feed straight away, before the server has answered: the count of
 * that emoji moves by one and the signed-in person's mark follows. Every other post and reaction is
 * left as it was. A request that fails is undone by reading the feed again.
 */
export function applyReaction(
  data: InfiniteData<FeedPage> | undefined,
  postId: string,
  emoji: ReactionEmoji,
  on: boolean,
): InfiniteData<FeedPage> | undefined {
  if (!data) return data
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      posts: page.posts.map((post) => {
        if (post.id !== postId) return post
        return {
          ...post,
          reactions: post.reactions.map((reaction) => {
            if (reaction.emoji !== emoji || reaction.mine === on) return reaction
            return {
              ...reaction,
              mine: on,
              count: Math.max(0, reaction.count + (on ? 1 : -1)),
            }
          }),
        }
      }),
    })),
  }
}
