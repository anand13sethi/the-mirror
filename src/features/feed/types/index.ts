/**
 * What a post is. Check-in posts are made by the database when someone saves a daily check-in, and
 * recaps when a weekly report is published; people make the other three.
 */
export type PostKind = 'update' | 'showing_off' | 'checkin' | 'poll' | 'recap'

export type UpdateCategory = 'general' | 'workout' | 'walking' | 'meal' | 'personal_best'

export type ShowingOffCategory =
  'face_skin' | 'hair' | 'lifestyle_presentation' | 'outfit' | 'grooming'

/** The only reactions there are. The database enforces the same set. */
export const REACTION_EMOJIS = ['🔥', '💪', '👏', '😂', '💀', '🙌'] as const

export type ReactionEmoji = (typeof REACTION_EMOJIS)[number]

/** One reaction on one post: how many people chose it, and whether the signed-in person did. */
export type ReactionSummary = {
  emoji: ReactionEmoji
  /** Everyone who chose it, the signed-in person included. */
  count: number
  mine: boolean
  /** Display names of the other people who chose it, never the signed-in person and never an email. */
  names: string[]
}

/** One person's vote on a poll, shown by display name (the owner decided votes are not secret). */
export type PollVoter = {
  userId: string
  /** Null if the voter's profile can no longer be read. */
  name: string | null
}

export type PollOption = {
  id: string
  label: string
  voters: PollVoter[]
}

/** The awards a weekly recap can give. The database stores the key; the words are the app's. */
export const RECAP_AWARD_KEYS = [
  'most_consistent',
  'streak_keeper',
  'sleep_champion',
  'most_hyped',
  'couch_mvp',
] as const

export type RecapAwardKey = (typeof RECAP_AWARD_KEYS)[number]

export type RecapWinner = {
  name: string
  /** The winning post, for the most-hyped award only. */
  postId: string | null
}

export type RecapAward = {
  award: RecapAwardKey
  /** Check-in days, weeks, nights, reactions or days over the steps target, by award. */
  value: number
  /** Everyone who tied for it, by display name. */
  winners: RecapWinner[]
}

/** The weekly recap card: which week, and who won what. Behaviour only, never body or ratings. */
export type Recap = {
  /** The Monday that starts the week, `YYYY-MM-DD`. */
  week: string
  awards: RecapAward[]
}

/** A post as the feed shows it. Names and photos only, never emails. */
export type FeedPost = {
  id: string
  kind: PostKind
  /** Null for a recap, which belongs to the group. */
  authorId: string | null
  /** Null if the author's profile can no longer be read, and for a recap. */
  authorName: string | null
  /** ISO timestamp, as the database wrote it (the paging cursor relies on its exact digits). */
  createdAt: string
  /** ISO timestamp of the last change to the text, or null if it was never edited. */
  editedAt: string | null
  updateCategory: UpdateCategory | null
  showingOffCategory: ShowingOffCategory | null
  body: string
  /** A short-lived signed URL for the private photo bucket, or null when there is no photo. */
  photoUrl: string | null
  /** Storage path of the photo. Used to sign its link again when the link stops working. */
  photoPath: string | null
  /** Always one entry per reaction, in REACTION_EMOJIS order. */
  reactions: ReactionSummary[]
  commentCount: number
  /** The options and votes of a poll, in order. Null for any other post. */
  poll: PollOption[] | null
  /** Set for a recap only. */
  recap: Recap | null
}

export type FeedComment = {
  id: string
  authorId: string
  /** Null if the author's profile can no longer be read. */
  authorName: string | null
  body: string
  /** ISO timestamp. */
  createdAt: string
}

/** Where the next page starts: just older than this post. Both parts come from the last post seen. */
export type FeedCursor = {
  createdAt: string
  id: string
}

/** One page of posts, newest first. `hasMore` says whether an older page exists. */
export type FeedPage = {
  posts: FeedPost[]
  hasMore: boolean
}

/**
 * One category to show: a kind of post, or one category of Updates or Showing Off. A personal best
 * is the Update category `personal_best`.
 */
export type CategoryFilter =
  | { type: 'update'; category: UpdateCategory }
  | { type: 'showing_off'; category: ShowingOffCategory }
  | { type: 'poll' }
  | { type: 'checkin' }

/** What the feed is narrowed to. All empty means the whole feed. */
export type FeedFilters = {
  category: CategoryFilter | null
  /** Only this member's posts. */
  authorId: string | null
  /** Text to find in post text (poll questions included), not case sensitive. Trimmed. */
  search: string
}

export const NO_FILTERS: FeedFilters = { category: null, authorId: null, search: '' }
