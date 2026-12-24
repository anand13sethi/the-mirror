import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { PHOTO_MAX_BYTES } from '../photo'
import type { NewPost } from '../types'
import { PHOTO_UPLOAD_FAILED, supabaseComposerService } from './supabase-composer-service'

/** Records the order of the storage and table calls, so a test can check upload comes first. */
const calls = vi.hoisted(() => [] as string[])
const upload = vi.hoisted(() => vi.fn())
const remove = vi.hoisted(() => vi.fn())
const insert = vi.hoisted(() => vi.fn())
const from = vi.hoisted(() => vi.fn())
const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({
  getSupabase: () => ({
    from,
    rpc,
    storage: { from: () => ({ upload, remove }) },
  }),
}))
// Resizing needs a browser image decoder, so the upload tests use a stand-in that returns a WebP.
const resizePhoto = vi.hoisted(() =>
  vi.fn(() => Promise.resolve(new File(['resized'], 'photo.webp', { type: 'image/webp' }))),
)
vi.mock('../photo-resize', () => ({ resizePhoto }))

const AUTHOR = 'user-1'
const photo = () => new File(['pixels'], 'photo.webp', { type: 'image/webp' })

beforeEach(() => {
  vi.resetAllMocks()
  resizePhoto.mockImplementation(() =>
    Promise.resolve(new File(['resized'], 'photo.webp', { type: 'image/webp' })),
  )
  calls.length = 0
  upload.mockImplementation(() => {
    calls.push('upload')
    return Promise.resolve({ data: { path: 'x' }, error: null })
  })
  remove.mockImplementation(() => {
    calls.push('remove')
    return Promise.resolve({ data: [], error: null })
  })
  insert.mockImplementation(() => {
    calls.push('insert')
    return Promise.resolve({ data: null, error: null })
  })
  from.mockImplementation(() => ({ insert }))
})

describe('supabaseComposerService.createPost', () => {
  it('uploads the photo before it inserts the post', async () => {
    const post: NewPost = {
      kind: 'update',
      authorId: AUTHOR,
      updateCategory: 'workout',
      body: 'Ran 5 km',
      photo: photo(),
    }
    await supabaseComposerService.createPost(post)
    expect(calls).toEqual(['upload', 'insert'])
  })

  it('stores the photo under the author’s own folder, with a random name and the right type', async () => {
    await supabaseComposerService.createPost({
      kind: 'showing_off',
      authorId: AUTHOR,
      showingOffCategory: 'hair',
      body: '',
      photo: photo(),
    })
    const [path, file, options] = upload.mock.calls[0] as [string, File, Record<string, unknown>]
    expect(path).toMatch(/^user-1\/[0-9a-f-]{36}\.webp$/)
    expect(file.type).toBe('image/webp')
    // A stored photo never changes, so the browser may keep it for a year.
    expect(options).toEqual({
      contentType: 'image/webp',
      upsert: false,
      cacheControl: '31536000',
    })
  })

  it('writes an update row with its category and no Showing Off category', async () => {
    await supabaseComposerService.createPost({
      kind: 'update',
      authorId: AUTHOR,
      updateCategory: 'meal',
      body: 'Oats',
      photo: null,
    })
    expect(upload).not.toHaveBeenCalled()
    expect(from).toHaveBeenCalledWith('posts')
    expect(insert).toHaveBeenCalledWith({
      author_id: AUTHOR,
      kind: 'update',
      update_category: 'meal',
      showing_off_category: null,
      body: 'Oats',
      photo_path: null,
    })
  })

  it('writes a Showing Off row with the photo path and no Update category', async () => {
    await supabaseComposerService.createPost({
      kind: 'showing_off',
      authorId: AUTHOR,
      showingOffCategory: 'grooming',
      body: '',
      photo: photo(),
    })
    const [path] = upload.mock.calls[0] as [string]
    expect(insert).toHaveBeenCalledWith({
      author_id: AUTHOR,
      kind: 'showing_off',
      update_category: null,
      showing_off_category: 'grooming',
      body: '',
      photo_path: path,
    })
  })

  it('removes the uploaded photo again when the insert fails', async () => {
    insert.mockImplementation(() => {
      calls.push('insert')
      return Promise.resolve({ data: null, error: { code: '42501', message: 'raw policy text' } })
    })
    const failure = await supabaseComposerService
      .createPost({
        kind: 'update',
        authorId: AUTHOR,
        updateCategory: 'general',
        body: 'Hi',
        photo: photo(),
      })
      .catch((error: unknown) => error)

    expect(calls).toEqual(['upload', 'insert', 'remove'])
    const [[removed]] = remove.mock.calls as [[string[]]]
    expect(removed).toHaveLength(1)
    expect(removed[0]).toMatch(/^user-1\//)
    expect(failure).toBeInstanceOf(AppError)
    expect((failure as AppError).code).toBe('forbidden')
    expect((failure as AppError).message).not.toContain('raw policy')
  })

  it('refuses a photo that is still over the stored limit after shrinking, and uploads nothing', async () => {
    resizePhoto.mockImplementation(() =>
      Promise.resolve(
        new File([new Uint8Array(PHOTO_MAX_BYTES + 1)], 'photo.webp', { type: 'image/webp' }),
      ),
    )
    const failure = await supabaseComposerService
      .createPost({
        kind: 'showing_off',
        authorId: AUTHOR,
        showingOffCategory: 'face_skin',
        body: '',
        photo: photo(),
      })
      .catch((error: unknown) => error)

    expect(calls).toEqual([])
    expect(insert).not.toHaveBeenCalled()
    expect((failure as AppError).code).toBe('validation')
  })

  it('shows a clear, safe message when the upload fails, and inserts nothing', async () => {
    upload.mockImplementation(() => {
      calls.push('upload')
      return Promise.resolve({ data: null, error: { message: 'Payload too large', status: 413 } })
    })
    const failure = await supabaseComposerService
      .createPost({
        kind: 'showing_off',
        authorId: AUTHOR,
        showingOffCategory: 'face_skin',
        body: '',
        photo: photo(),
      })
      .catch((error: unknown) => error)

    expect(calls).toEqual(['upload'])
    expect(insert).not.toHaveBeenCalled()
    expect((failure as AppError).message).toBe(PHOTO_UPLOAD_FAILED)
    expect((failure as AppError).message).not.toContain('Payload')
  })

  it('still reports the insert failure when the clean-up itself throws', async () => {
    insert.mockImplementation(() => Promise.resolve({ data: null, error: { code: '23514' } }))
    remove.mockRejectedValue(new Error('storage is down'))
    await expect(
      supabaseComposerService.createPost({
        kind: 'update',
        authorId: AUTHOR,
        updateCategory: 'general',
        body: '',
        photo: photo(),
      }),
    ).rejects.toBeInstanceOf(AppError)
  })
})

describe('supabaseComposerService.createPoll', () => {
  it('makes the poll through the database function, which checks the limits again', async () => {
    rpc.mockResolvedValue({ data: 'poll-1', error: null })
    await supabaseComposerService.createPoll({ question: 'When?', options: ['AM', 'PM'] })
    expect(rpc).toHaveBeenCalledWith('create_poll', {
      p_question: 'When?',
      p_options: ['AM', 'PM'],
    })
    // No photo, so nothing is uploaded and no row is inserted from here.
    expect(upload).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
  })

  it('throws a safe AppError when the database refuses', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'raw detail' } })
    const failure = await supabaseComposerService
      .createPoll({ question: 'When?', options: ['AM', 'PM'] })
      .catch((error: unknown) => error)
    expect((failure as Error).message).not.toContain('raw detail')
    expect((failure as { code: string }).code).toBe('forbidden')
  })
})
