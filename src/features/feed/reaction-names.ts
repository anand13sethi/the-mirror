import type { ReactionSummary } from './types'

/** One line of "who reacted": the emoji and the names, the signed-in person first as "You". */
export type ReactionWho = { emoji: string; text: string }

/**
 * Who chose each reaction, by display name. The signed-in person is "You". A reaction whose person
 * cannot be named (their profile is gone) is counted as "1 other" rather than left out, so the names
 * always add up to the count. Reactions nobody chose are left out.
 */
export function reactionWho(reactions: ReactionSummary[]): ReactionWho[] {
  return reactions.flatMap((reaction) => {
    if (reaction.count === 0) return []
    const names = reaction.mine ? ['You', ...reaction.names] : [...reaction.names]
    const unnamed = reaction.count - names.length
    if (unnamed > 0) names.push(unnamed === 1 ? '1 other' : `${unnamed} others`)
    return [{ emoji: reaction.emoji, text: names.join(', ') }]
  })
}
