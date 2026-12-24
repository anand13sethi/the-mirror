import type { HomeCounts } from '../types'

/**
 * The seam between Home and the database for its counts. Implementations throw `AppError` with
 * user-safe messages. The database decides who may ask (members and the Ghost).
 */
export type HomeService = {
  /** The four numbers Home shows, in one request. */
  counts(): Promise<HomeCounts>
}
