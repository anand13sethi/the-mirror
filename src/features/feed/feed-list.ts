import type { FeedPage, FeedPost } from './types'

/** How long the latest weekly recap stays at the top, before it settles into its place by date. */
export const RECAP_PIN_MS = 3 * 24 * 60 * 60_000

/** Pages can overlap when a new post arrives between two loads, so each post appears once. */
export function uniquePosts(pages: FeedPage[]): FeedPost[] {
  const seen = new Set<string>()
  const list: FeedPost[] = []
  for (const page of pages) {
    for (const post of page.posts) {
      if (seen.has(post.id)) continue
      seen.add(post.id)
      list.push(post)
    }
  }
  return list
}

/**
 * Puts the newest weekly recap first while it is under three days old. Past that it keeps the place
 * its date gives it. Only the whole feed has a top, so a filtered view is left in date order.
 */
export function pinRecap(list: FeedPost[], now: number): FeedPost[] {
  const recap = list.find(
    (post) => post.kind === 'recap' && now - new Date(post.createdAt).getTime() < RECAP_PIN_MS,
  )
  if (!recap || list[0] === recap) return list
  return [recap, ...list.filter((post) => post !== recap)]
}
