import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { fitWithin, PHOTO_MAX_EDGE, resizePhoto } from './photo-resize'

describe('fitWithin', () => {
  it('keeps a photo that is already small enough, unchanged', () => {
    expect(fitWithin(1200, 900)).toEqual({ width: 1200, height: 900 })
    expect(fitWithin(PHOTO_MAX_EDGE, 300)).toEqual({ width: PHOTO_MAX_EDGE, height: 300 })
  })

  it('scales a landscape photo so its width is the longest side', () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 })
  })

  it('scales a portrait phone photo so its height is the longest side', () => {
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 })
  })

  it('never returns a side smaller than one pixel', () => {
    expect(fitWithin(40000, 1, 1600)).toEqual({ width: 1600, height: 1 })
  })
})

type FakeCanvas = {
  width: number
  height: number
  getContext: () => unknown
  toBlob: (callback: (blob: Blob | null) => void, type: string) => void
}

/**
 * A browser stand-in: the decoder reports the picture's size, and the canvas encodes WebP only when
 * `supportsWebp` is true. Browsers that cannot encode WebP give PNG, which is what this mimics.
 */
function stubBrowser({
  width = 4032,
  height = 3024,
  supportsWebp = true,
  decodeError = false,
}: { width?: number; height?: number; supportsWebp?: boolean; decodeError?: boolean } = {}) {
  const close = vi.fn()
  const drawn: { width: number; height: number }[] = []
  const context = {
    fillStyle: '',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  }
  const canvases: FakeCanvas[] = []
  const createImageBitmap = vi.fn(() =>
    decodeError
      ? Promise.reject(new Error('not an image'))
      : Promise.resolve({ width, height, close }),
  )
  vi.stubGlobal('createImageBitmap', createImageBitmap)

  const original = document.createElement.bind(document)
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'canvas') return original(tag)
    const canvas: FakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => context,
      toBlob: (callback, type) => {
        drawn.push({ width: canvas.width, height: canvas.height })
        const produced = type === 'image/webp' && !supportsWebp ? 'image/png' : type
        callback(new Blob(['encoded'], { type: produced }))
      },
    }
    canvases.push(canvas)
    return canvas as unknown as HTMLCanvasElement
  })
  return { close, createImageBitmap, drawn, context, canvases }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('resizePhoto', () => {
  it('stores a WebP no longer than PHOTO_MAX_EDGE on its longest side', async () => {
    const browser = stubBrowser({ width: 4032, height: 3024 })
    const file = await resizePhoto(new File(['original'], 'IMG_0001.HEIC', { type: 'image/jpeg' }))
    expect(browser.drawn).toEqual([{ width: 1600, height: 1200 }])
    expect(file.type).toBe('image/webp')
    expect(file.name).toBe('photo.webp')
    expect(browser.close).toHaveBeenCalledTimes(1)
  })

  it('decodes with the photo rotated upright, as the camera meant it', async () => {
    const browser = stubBrowser()
    await resizePhoto(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    expect(browser.createImageBitmap).toHaveBeenCalledWith(expect.any(File), {
      imageOrientation: 'from-image',
    })
  })

  it('falls back to JPEG on a browser that cannot encode WebP', async () => {
    stubBrowser({ supportsWebp: false })
    const file = await resizePhoto(new File(['x'], 'a.png', { type: 'image/png' }))
    expect(file.type).toBe('image/jpeg')
    expect(file.name).toBe('photo.jpg')
  })

  it('paints a white base first, so a transparent PNG does not turn black', async () => {
    const browser = stubBrowser({ width: 800, height: 600 })
    await resizePhoto(new File(['x'], 'a.png', { type: 'image/png' }))
    expect(browser.context.fillRect).toHaveBeenCalledWith(0, 0, 800, 600)
    expect(browser.context.fillStyle).toBe('#ffffff')
  })

  it('says a safe message when the file is not a picture it can read', async () => {
    stubBrowser({ decodeError: true })
    const failure = await resizePhoto(new File(['nope'], 'a.jpg', { type: 'image/jpeg' })).catch(
      (error: unknown) => error,
    )
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('validation')
    expect((failure as AppError).message).toMatch(/couldn't be read/)
  })
})
