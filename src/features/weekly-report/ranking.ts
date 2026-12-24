import type { LiveMember, ReportMember } from './types'

export type RankedMember = ReportMember & {
  /** Competition ranking: members with the same targets and streak share a rank (1, 1, 3). */
  rank: number
}

/**
 * The leaderboard order: most targets hit this week first (0 to 3), then the longer streak. The
 * name and id only order people who are otherwise level, so the list never shuffles between reads.
 */
export function rankMembers(members: readonly ReportMember[]): RankedMember[] {
  const sorted = [...members].sort(
    (a, b) =>
      b.targetsHit - a.targetsHit ||
      b.streak - a.streak ||
      a.displayName.localeCompare(b.displayName) ||
      a.userId.localeCompare(b.userId),
  )
  let rank = 0
  let previous: ReportMember | undefined
  return sorted.map((member, index) => {
    const level =
      previous !== undefined &&
      previous.targetsHit === member.targetsHit &&
      previous.streak === member.streak
    if (!level) rank = index + 1
    previous = member
    return { ...member, rank }
  })
}

export type RankedLiveMember = LiveMember & {
  /** Competition ranking: members with the same targets and score share a rank. */
  rank: number
}

/**
 * The order for the week so far: most targets hit first, then the higher score. The name and id
 * only order people who are otherwise level, so the list never shuffles between reads.
 */
export function rankLiveMembers(members: readonly LiveMember[]): RankedLiveMember[] {
  const sorted = [...members].sort(
    (a, b) =>
      b.targetsHit - a.targetsHit ||
      b.score - a.score ||
      a.displayName.localeCompare(b.displayName) ||
      a.userId.localeCompare(b.userId),
  )
  let rank = 0
  let previous: LiveMember | undefined
  return sorted.map((member, index) => {
    const level =
      previous !== undefined &&
      previous.targetsHit === member.targetsHit &&
      previous.score === member.score
    if (!level) rank = index + 1
    previous = member
    return { ...member, rank }
  })
}
