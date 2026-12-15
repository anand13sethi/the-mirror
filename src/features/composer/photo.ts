/** The most a post photo may weigh. Matches the `post-photos` bucket limit (5 MB). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024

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
  if (file.size > PHOTO_MAX_BYTES) return 'That photo is over 5 MB. Choose a smaller one.'
  return null
}
