import { AppError } from '@/lib/errors'

/**
 * The longest side a stored photo keeps. The feed shows a photo about 450 CSS pixels wide, and the
 * fullscreen view on a phone is about 430 CSS pixels at 3x, so 1600 keeps the fullscreen view sharp
 * while a 12-megapixel phone photo shrinks to a fraction of its size.
 */
export const PHOTO_MAX_EDGE = 1600

const QUALITY = 0.85
const UNREADABLE = "That photo couldn't be read. Try a different JPEG, PNG or WebP photo."

/** The size a photo is drawn at: the same shape, with the longest side at most `maxEdge`. */
export function fitWithin(
  width: number,
  height: number,
  maxEdge: number = PHOTO_MAX_EDGE,
): { width: number; height: number } {
  const longest = Math.max(width, height)
  if (longest <= maxEdge) return { width, height }
  const scale = maxEdge / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY))
}

/**
 * Makes the photo that is actually stored: rotated upright, the longest side at most
 * PHOTO_MAX_EDGE, and re-encoded as WebP. Re-encoding also drops the camera's metadata (location,
 * device, time). Browsers that cannot encode WebP (Safari) give PNG, so those get JPEG instead. The
 * result is always a JPEG, PNG or WebP that the composer's type check accepts.
 */
export async function resizePhoto(file: File): Promise<File> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch (cause) {
    throw new AppError('validation', { message: UNREADABLE, cause })
  }
  let canvas: HTMLCanvasElement | null = null
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height)
    canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new AppError('unknown')
    // A white base, so a transparent PNG does not turn black when it is stored as a JPEG.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
    context.drawImage(bitmap, 0, 0, width, height)

    let blob = await encode(canvas, 'image/webp')
    if (blob?.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg')
    if (!blob) throw new AppError('unknown')
    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg'
    return new File([blob], `photo.${extension}`, { type: blob.type })
  } finally {
    bitmap.close()
    // A canvas keeps its pixel buffer until it is collected. Shrinking it frees that memory now,
    // which matters on a phone after a 12-megapixel photo.
    if (canvas) {
      canvas.width = 0
      canvas.height = 0
    }
  }
}
