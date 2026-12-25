import { istDay } from '@/features/checkins'
import type { SeriesPoint } from './series'
import type { ReceivedRating } from './types'

export type RatingKey = 'faceSkin' | 'hair' | 'presentation'

/** The categories in the order they are shown. The names match the ones raters see. */
export const RATING_KEYS: readonly { key: RatingKey; label: string }[] = [
  { key: 'faceSkin', label: 'Face & Skin' },
  { key: 'hair', label: 'Hair' },
  { key: 'presentation', label: 'Presentation' },
]

/** A rating's day, in IST like every other day in the app. */
export function ratingDay(rating: ReceivedRating): string {
  return istDay(new Date(rating.postedAt))
}

/** "4.2 out of 5". */
export function formatAverage(value: number): string {
  return `${value.toFixed(1)} out of 5`
}

/**
 * One category's average per day, oldest first. Two rated posts on the same day are joined into
 * one point, weighted by how many people rated each, so a day is one dot and nobody's score is
 * counted twice.
 */
export function ratingSeries(
  ratings: readonly ReceivedRating[],
  key: RatingKey,
): (SeriesPoint & { rated: number })[] {
  const days = new Map<string, { total: number; rated: number }>()
  for (const rating of ratings) {
    if (rating.ratedCount <= 0) continue
    const day = ratingDay(rating)
    const entry = days.get(day) ?? { total: 0, rated: 0 }
    entry.total += rating[key] * rating.ratedCount
    entry.rated += rating.ratedCount
    days.set(day, entry)
  }
  return [...days]
    .map(([day, entry]) => ({
      day,
      value: Math.round((entry.total / entry.rated) * 100) / 100,
      rated: entry.rated,
    }))
    .sort((a, b) => a.day.localeCompare(b.day))
}
