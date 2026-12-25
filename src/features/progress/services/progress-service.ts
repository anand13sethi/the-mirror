import type {
  CircleGoal,
  Goal,
  MyDataExport,
  NewGoal,
  ProgressPhoto,
  ReceivedRating,
} from '../types'

/**
 * The seam between the UI and the database for what Progress adds: the personal goal, private
 * progress photos, the ratings the caller received and the data export. Implementations throw
 * `AppError` with user-safe messages. Every call is the caller's own; the database is the real
 * boundary (a weight goal and a progress photo are owner only), and these calls only ask.
 */
export type ProgressService = {
  /** The caller's own goal, or null when there is none. */
  getGoal(userId: string): Promise<Goal | null>
  /** Sets the caller's goal, replacing the one there. The goal then counts from today. */
  saveGoal(input: NewGoal): Promise<Goal>
  /** Removes the caller's goal. */
  deleteGoal(userId: string): Promise<void>
  /** The habit goals other members have that have not ended. Never a body goal. */
  listCircleGoals(userId: string, today: string): Promise<CircleGoal[]>

  /** The caller's own progress photos, newest week first, each with a short-lived link. */
  listPhotos(userId: string): Promise<ProgressPhoto[]>
  /** Resizes and stores a photo for this week, and records it. */
  addPhoto(userId: string, file: File): Promise<ProgressPhoto>
  /** Removes a photo. The file is cleared by the cleanup queue shortly after. */
  deletePhoto(photoId: string): Promise<void>

  /** The averages of the caller's own rated posts, oldest first. */
  listReceivedRatings(): Promise<ReceivedRating[]>

  /** Everything the caller has put into the app, as one document. */
  exportMyData(): Promise<MyDataExport>
}
