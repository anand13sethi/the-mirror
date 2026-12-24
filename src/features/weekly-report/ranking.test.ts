import { describe, expect, it } from 'vitest'
import type { LiveMember, ReportMember } from './types'
import { rankLiveMembers, rankMembers } from './ranking'

function member(
  displayName: string,
  targetsHit: number,
  streak: number,
  userId = `id-${displayName}`,
): ReportMember {
  return {
    userId,
    displayName,
    sleepDays: 0,
    workoutDays: 0,
    stepsDays: 0,
    targetsHit,
    score: 0,
    streak,
  }
}

describe('rankMembers', () => {
  it('orders by targets hit, most first', () => {
    const ranked = rankMembers([member('Cara', 1, 0), member('Alice', 3, 0), member('Bob', 2, 0)])
    expect(ranked.map((row) => [row.displayName, row.rank])).toEqual([
      ['Alice', 1],
      ['Bob', 2],
      ['Cara', 3],
    ])
  })

  it('breaks a tie on targets with the longer streak', () => {
    const ranked = rankMembers([member('Bob', 2, 1), member('Alice', 2, 4), member('Cara', 2, 0)])
    expect(ranked.map((row) => row.displayName)).toEqual(['Alice', 'Bob', 'Cara'])
    expect(ranked.map((row) => row.rank)).toEqual([1, 2, 3])
  })

  it('gives people level on targets and streak the same rank, then orders them by name', () => {
    const ranked = rankMembers([
      member('Cara', 2, 2),
      member('Bob', 2, 2),
      member('Alice', 3, 0),
      member('Dana', 1, 0),
    ])
    expect(ranked.map((row) => [row.displayName, row.rank])).toEqual([
      ['Alice', 1],
      ['Bob', 2],
      ['Cara', 2],
      ['Dana', 4],
    ])
  })

  it('does not change the order it was given, and handles an empty list', () => {
    const input = [member('Bob', 1, 0), member('Alice', 2, 0)]
    rankMembers(input)
    expect(input.map((row) => row.displayName)).toEqual(['Bob', 'Alice'])
    expect(rankMembers([])).toEqual([])
  })
})

function live(displayName: string, targetsHit: number, score: number): LiveMember {
  return {
    userId: `id-${displayName}`,
    displayName,
    sleepDays: 0,
    workoutDays: 0,
    stepsDays: 0,
    targetsHit,
    score,
  }
}

describe('rankLiveMembers', () => {
  it('orders by targets hit, then by the higher score', () => {
    const ranked = rankLiveMembers([live('Bob', 1, 40), live('Cara', 1, 60), live('Alice', 2, 10)])
    expect(ranked.map((m) => m.displayName)).toEqual(['Alice', 'Cara', 'Bob'])
  })

  it('gives people level on targets and score the same rank, then orders them by name', () => {
    const ranked = rankLiveMembers([live('Fay', 1, 50), live('Alice', 3, 90), live('Cara', 1, 50)])
    expect(ranked.map((m) => [m.displayName, m.rank])).toEqual([
      ['Alice', 1],
      ['Cara', 2],
      ['Fay', 2],
    ])
  })

  it('does not change the order it was given, and handles an empty list', () => {
    const input = [live('Bob', 0, 0), live('Alice', 1, 1)]
    rankLiveMembers(input)
    expect(input.map((m) => m.displayName)).toEqual(['Bob', 'Alice'])
    expect(rankLiveMembers([])).toEqual([])
  })
})
