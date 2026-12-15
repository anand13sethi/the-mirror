/** What a post is. Check-in posts are made by the database when someone saves a daily check-in. */
export type PostKind = 'update' | 'showing_off' | 'checkin'

export type UpdateCategory = 'general' | 'workout' | 'walking' | 'meal' | 'personal_best'

export type ShowingOffCategory =
  'face_skin' | 'hair' | 'lifestyle_presentation' | 'outfit' | 'grooming'

/** The only reactions there are. The database enforces the same set. */
export const REACTION_EMOJIS = ['🔥', '💪', '👏', '😂', '💀', '🙌'] as const

export type ReactionEmoji = (typeof REACTION_EMOJIS)[number]

/** One reaction on one post: how many people chose it, and whether the signed-in person did. */
export type ReactionSummary = {
  emoji: ReactionEmoji
  count: number
  mine: boolean
}

/** A post as the feed shows it. Names and photos only, never emails. */
export type FeedPost = {
  id: string
  kind: PostKind
  authorId: string
  /** Null if the author's profile can no longer be read. */
  authorName: string | null
  /** ISO timestamp. */
  createdAt: string
  updateCategory: UpdateCategory | null
  showingOffCategory: ShowingOffCategory | null
  body: string
  /** A short-lived signed URL for the private photo bucket, or null when there is no photo. */
  photoUrl: string | null
  /** Storage path of the photo. Used only to remove the photo together with its post. */
  photoPath: string | null
  /** Always one entry per reaction, in REACTION_EMOJIS order. */
  reactions: ReactionSummary[]
  commentCount: number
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

/** One page of posts, newest first. `hasMore` says whether another page exists. */
export type FeedPage = {
  posts: FeedPost[]
  hasMore: boolean
}
