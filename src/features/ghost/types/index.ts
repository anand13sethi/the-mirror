/** The kinds of post, as the feed stores them. */
export type PostKind = 'update' | 'showing_off' | 'checkin'

/**
 * A current member, as the Ghost sees them. Names and dates only, never an email.
 * `admittedByName` is null when nobody is recorded as having admitted them.
 */
export type GhostMember = {
  id: string
  displayName: string
  joinedAt: string
  admittedByName: string | null
}

/** Someone who signed up and is not yet a member (never an email). */
export type GhostWaitingAccount = {
  id: string
  displayName: string
  signedUpAt: string
}

/** A recent post, with its author's name. The body and photo are not shown here. */
export type RecentPost = {
  id: string
  authorName: string
  kind: PostKind
  createdAt: string
}

/** Something the Ghost can do from the console. Each one is checked by the database. */
export type GhostAction =
  | { type: 'admit'; userId: string }
  | { type: 'remove'; userId: string }
  | { type: 'delete-post'; postId: string }
