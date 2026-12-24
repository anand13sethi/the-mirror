import { describe, expect, it } from 'vitest'
import { pinRecap, RECAP_PIN_MS, uniquePosts } from './feed-list'
import type { FeedPost } from './types'

function post(id: string, kind: FeedPost['kind'], createdAt: string): FeedPost {
  return { id, kind, createdAt } as FeedPost
}

describe('uniquePosts', () => {
  it('shows a post once when two pages overlap', () => {
    const a = post('a', 'update', '2026-12-15T10:00:00Z')
    const b = post('b', 'update', '2026-12-15T09:00:00Z')
    expect(
      uniquePosts([
        { posts: [a, b], hasMore: true },
        { posts: [b], hasMore: false },
      ]),
    ).toEqual([a, b])
  })
})

describe('pinRecap', () => {
  const NOW = new Date('2026-12-28T08:00:00Z').getTime()
  const recap = post('recap', 'recap', '2026-12-27T18:25:00Z')
  const newer = post('new', 'update', '2026-12-28T06:00:00Z')
  const older = post('old', 'update', '2026-12-26T06:00:00Z')

  it('moves a recent recap to the top', () => {
    expect(pinRecap([newer, recap, older], NOW).map((p) => p.id)).toEqual(['recap', 'new', 'old'])
  })

  it('leaves the order alone once the recap is three days old', () => {
    expect(pinRecap([newer, recap, older], NOW + RECAP_PIN_MS).map((p) => p.id)).toEqual([
      'new',
      'recap',
      'old',
    ])
  })

  it('leaves a feed without a recap as it is', () => {
    const list = [newer, older]
    expect(pinRecap(list, NOW)).toBe(list)
  })
})
