// How long an answer counts as fresh, by what kind of data it is. A fresh answer is not asked for
// again on focus or on mount; `createQueryClient` keeps a short default (30 seconds) for anything
// that does not name one, which is what the feed and the unread count want. A save always
// invalidates the queries it changes, whatever their freshness.

/** Lists that change when someone acts in the circle (votes, proposals, who is waiting), and pending ratings. */
export const CIRCLE_STALE_MS = 5 * 60_000

/** The caller's own check-ins: only the caller writes them, and a save invalidates them. */
export const OWN_CHECKINS_STALE_MS = 10 * 60_000
