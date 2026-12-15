/**
 * The three things a member rates on a Showing Off post. Each is a whole number from 1 to 5, and
 * the database checks the range.
 */
export type Scores = {
  faceSkin: number
  hair: number
  presentation: number
}

/** The average of each category out of 5, or null when nobody has rated yet. */
export type Averages = {
  faceSkin: number | null
  hair: number | null
  presentation: number | null
}

/** One rating, attributed by display name. Never an email. */
export type Rater = Scores & {
  displayName: string
}

/** Everything the group sees about one Showing Off post's ratings. */
export type PostRatingSummary = {
  postId: string
  /** How many current members have rated this post. */
  ratedCount: number
  /** How many people are current members (the Ghost is not counted). */
  memberCount: number
  averages: Averages
  /** The mean of the three category averages, or null when nobody has rated yet. */
  overall: number | null
  /** The signed-in person's own scores, or null when they have not rated (or are not a member). */
  mine: Scores | null
  raters: Rater[]
}

/** A Showing Off post the signed-in member has not rated and did not write. */
export type PendingRating = {
  postId: string
  /** Null if the author's profile can no longer be read. */
  authorName: string | null
  /** ISO timestamp. */
  createdAt: string
}
