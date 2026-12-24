import type { InfiniteData } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { applyReaction } from './reactions-cache'
import type { FeedPage, FeedPost, ReactionSummary } from './types'

function reactions(counts: Partial<Record<string, [number, boolean]>> = {}): ReactionSummary[] {
  return ['🔥', '💪', '👏', '😂', '💀', '🙌'].map((emoji) => {
    const [count, mine] = counts[emoji] ?? [0, false]
    return { emoji, count, mine, names: [] } as ReactionSummary
  })
}

function post(id: string, list: ReactionSummary[]): FeedPost {
  return {
    id,
    kind: 'update',
    authorId: 'a',
    authorName: 'Alice',
    createdAt: '2026-12-15T10:00:00Z',
    updateCategory: 'general',
    showingOffCategory: null,
    body: 'Hi',
    photoUrl: null,
    photoPath: null,
    reactions: list,
    commentCount: 0,
    editedAt: null,
    poll: null,
    recap: null,
  }
}

function feed(...posts: FeedPost[]): InfiniteData<FeedPage> {
  return { pages: [{ posts, hasMore: false }], pageParams: [0] }
}

describe('applyReaction', () => {
  it('adds one to the emoji and marks it as mine, on the post that was reacted to', () => {
    const data = feed(post('p1', reactions({ '🔥': [2, false] })), post('p2', reactions()))
    const next = applyReaction(data, 'p1', '🔥', true)
    expect(next?.pages[0]?.posts[0]?.reactions.find((r) => r.emoji === '🔥')).toEqual({
      emoji: '🔥',
      count: 3,
      mine: true,
      names: [],
    })
    // The other post is the same object, so nothing else re-renders.
    expect(next?.pages[0]?.posts[1]).toBe(data.pages[0]?.posts[1])
  })

  it('takes one away and clears the mark when the reaction is removed', () => {
    const data = feed(post('p1', reactions({ '👏': [1, true] })))
    const next = applyReaction(data, 'p1', '👏', false)
    expect(next?.pages[0]?.posts[0]?.reactions.find((r) => r.emoji === '👏')).toEqual({
      emoji: '👏',
      count: 0,
      mine: false,
      names: [],
    })
  })

  it('never goes below zero', () => {
    const data = feed(post('p1', reactions({ '💀': [0, true] })))
    const next = applyReaction(data, 'p1', '💀', false)
    expect(next?.pages[0]?.posts[0]?.reactions.find((r) => r.emoji === '💀')?.count).toBe(0)
  })

  it('leaves the data alone when there is none yet', () => {
    expect(applyReaction(undefined, 'p1', '🔥', true)).toBeUndefined()
  })

  it('keeps one summary per emoji, in the same order', () => {
    const data = feed(post('p1', reactions()))
    const next = applyReaction(data, 'p1', '🙌', true)
    expect(next?.pages[0]?.posts[0]?.reactions.map((r) => r.emoji)).toEqual(
      reactions().map((r) => r.emoji),
    )
  })
})
