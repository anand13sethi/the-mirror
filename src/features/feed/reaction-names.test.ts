import { describe, expect, it } from 'vitest'
import { reactionWho } from './reaction-names'
import type { ReactionSummary } from './types'

const summary = (emoji: string, count: number, mine: boolean, names: string[]) =>
  ({ emoji, count, mine, names }) as ReactionSummary

describe('reactionWho', () => {
  it('lists names per emoji with the signed-in person first as "You"', () => {
    expect(
      reactionWho([summary('🔥', 3, true, ['Asha', 'Ravi']), summary('💪', 1, false, ['Meera'])]),
    ).toEqual([
      { emoji: '🔥', text: 'You, Asha, Ravi' },
      { emoji: '💪', text: 'Meera' },
    ])
  })

  it('leaves out reactions nobody chose', () => {
    expect(reactionWho([summary('🔥', 0, false, [])])).toEqual([])
  })

  it('counts a person who cannot be named, so the names add up to the count', () => {
    expect(reactionWho([summary('🔥', 3, false, ['Asha'])])).toEqual([
      { emoji: '🔥', text: 'Asha, 2 others' },
    ])
    expect(reactionWho([summary('🔥', 2, true, [])])).toEqual([
      { emoji: '🔥', text: 'You, 1 other' },
    ])
  })
})
