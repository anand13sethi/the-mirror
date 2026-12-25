import { describe, expect, it } from 'vitest'
import { formatAverage, ratingSeries } from './my-ratings'
import type { ReceivedRating } from './types'

function rating(
  postedAt: string,
  ratedCount: number,
  scores: [number, number, number],
): ReceivedRating {
  return {
    postId: `p-${postedAt}`,
    postedAt,
    ratedCount,
    faceSkin: scores[0],
    hair: scores[1],
    presentation: scores[2],
  }
}

describe('ratingSeries', () => {
  it('has one point per day, oldest first, for one category', () => {
    const series = ratingSeries(
      [
        rating('2026-12-10T10:00:00Z', 2, [4, 3, 5]),
        rating('2026-11-02T10:00:00Z', 3, [3.5, 3, 4]),
      ],
      'faceSkin',
    )
    expect(series.map((point) => [point.day, point.value, point.rated])).toEqual([
      ['2026-11-02', 3.5, 3],
      ['2026-12-10', 4, 2],
    ])
  })

  it('keeps the categories apart', () => {
    const ratings = [rating('2026-12-10T10:00:00Z', 2, [4, 3, 5])]
    expect(ratingSeries(ratings, 'hair')[0]?.value).toBe(3)
    expect(ratingSeries(ratings, 'presentation')[0]?.value).toBe(5)
  })

  it('joins two posts of one day weighted by how many people rated each', () => {
    const series = ratingSeries(
      [rating('2026-12-10T05:00:00Z', 1, [5, 5, 5]), rating('2026-12-10T12:00:00Z', 3, [3, 3, 3])],
      'faceSkin',
    )
    expect(series).toHaveLength(1)
    expect(series[0]).toMatchObject({ day: '2026-12-10', value: 3.5, rated: 4 })
  })

  it('puts a late evening post on the next IST day, like every other day in the app', () => {
    const series = ratingSeries([rating('2026-12-10T19:00:00Z', 2, [4, 4, 4])], 'hair')
    expect(series[0]?.day).toBe('2026-12-11')
  })

  it('skips a post nobody has rated', () => {
    expect(ratingSeries([rating('2026-12-10T10:00:00Z', 0, [0, 0, 0])], 'hair')).toEqual([])
    expect(ratingSeries([], 'hair')).toEqual([])
  })
})

describe('formatAverage', () => {
  it('writes one decimal out of five', () => {
    expect(formatAverage(4.25)).toBe('4.3 out of 5')
    expect(formatAverage(3)).toBe('3.0 out of 5')
  })
})
