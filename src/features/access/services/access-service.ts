import type { Access } from '../types'

/**
 * The seam between the UI and the database for "may this person see the group?". Implementations
 * throw `AppError` with user-safe messages.
 */
export type AccessService = {
  getAccess(): Promise<Access>
}
