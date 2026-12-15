/** The order the categories are shown in, and the order the scores are listed in. */
export const RATING_CATEGORIES = ['faceSkin', 'hair', 'presentation'] as const

export type RatingCategory = (typeof RATING_CATEGORIES)[number]

export const RATING_CATEGORY_LABELS: Record<RatingCategory, string> = {
  faceSkin: 'Face & Skin',
  hair: 'Hair',
  presentation: 'Presentation',
}

/** The only values a score can take. */
export const SCORE_VALUES = [1, 2, 3, 4, 5] as const

export const RATING_DISCLAIMER = 'Scores are subjective impressions, not objective measurements.'

/** The number of pending posts the Feed lists at most. The database caps the limit too. */
export const PENDING_LIMIT = 5

/** One decimal, or a neutral word when there is no number. Averages are never invented. */
export function formatScore(value: number | null): string {
  return value === null ? 'Not rated yet' : `${value.toFixed(1)} out of 5`
}

/** Local date and time, e.g. "15 Dec, 6:40 PM". Invalid input shows a neutral word. */
export function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  return date.toLocaleString('en-GB', {
    hour12: true,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}
