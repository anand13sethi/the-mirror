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

/** A recent post, with its author's name, its text (empty for a photo alone) and a photo link. */
export type RecentPost = {
  id: string
  authorName: string
  kind: PostKind
  createdAt: string
  body: string
  /** A short-lived signed link to the photo, or null when there is none or it could not be signed. */
  photoUrl: string | null
}

/**
 * How one member is doing, as counts and dates only: no body metrics, no push endpoints, no email.
 * `lastCheckinDay` is an IST calendar day (YYYY-MM-DD).
 */
export type MemberActivity = {
  userId: string
  displayName: string
  lastPostAt: string | null
  lastCheckinDay: string | null
  /** Check-ins in the last 14 days, today included (0 to 14). */
  checkinDays14: number
  notificationsOn: boolean
  /** Whether this member has set up push on a phone. Never says where. */
  pushEnabled: boolean
}

/** What a line of the admin log records. */
export type AdminActionKind = 'admit' | 'remove' | 'delete_post' | 'publish_report'

/** One line of the admin log. `target` is a name, "post by <name>" or "week of <date>". */
export type AdminActionEntry = {
  id: string
  action: AdminActionKind
  target: string
  createdAt: string
  /** The Ghost who did it, or null if that account is gone. */
  actorName: string | null
}

/** Something the Ghost can do from the console. Each one is checked by the database. */
export type GhostAction =
  | { type: 'admit'; userId: string }
  | { type: 'remove'; userId: string }
  | { type: 'delete-post'; postId: string }
  /** Publishes a finished week's report that was missed. `week` is its Monday (YYYY-MM-DD). */
  | { type: 'publish-report'; week: string }
