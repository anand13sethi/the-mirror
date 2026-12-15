import type { Profile } from '../types'

/**
 * The seam between the UI and the database for the member's own profile. Implementations throw
 * `AppError` with user-safe messages. The database decides what may be read and changed (row level
 * security allows each person to read and update only their own profile, and only the display name).
 */
export type ProfileService = {
  /** The caller's own profile. */
  getProfile(userId: string): Promise<Profile>
  /** Changes the caller's own display name. The database checks the rule again. */
  updateDisplayName(userId: string, displayName: string): Promise<void>
}
