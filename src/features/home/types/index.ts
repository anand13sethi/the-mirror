/** The small numbers Home shows, counted by the database in one request. */
export type HomeCounts = {
  /** People at the door (the waiting list). */
  waiting: number
  /** Open proposals the caller has not voted on. Zero for the Ghost, who does not vote. */
  openVotes: number
  /** Showing Off posts the caller has not rated. At most 50. Zero for the Ghost. */
  pendingRatings: number
  /** The caller's unread notifications. Zero for the Ghost. */
  unreadNotifications: number
}
