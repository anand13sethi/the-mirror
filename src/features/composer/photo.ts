/** The most a post photo may weigh once stored. Matches the `post-photos` bucket limit (5 MB). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024

/**
 * The largest photo the app will take from the device. Phone photos are often bigger than the stored
 * limit; they are shrunk before upload (see `photo-resize.ts`), so only the shrunk copy must fit.
 */
export const PHOTO_PICK_MAX_BYTES = 25 * 1024 * 1024

/** The photo types the bucket accepts, with the file extension each one is stored under. */
export const PHOTO_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export const PHOTO_ACCEPT = Object.keys(PHOTO_EXTENSIONS).join(',')

/** A user-safe reason the photo cannot be used, or null when it can. */
export function photoProblem(file: { type: string; size: number }): string | null {
  if (!Object.hasOwn(PHOTO_EXTENSIONS, file.type)) return 'Use a JPEG, PNG or WebP photo.'
  if (file.size > PHOTO_PICK_MAX_BYTES) return 'That photo is over 25 MB. Choose a smaller one.'
  return null
}
