// @vitest-environment node
// Tests for the path guard in the cleanup-photos Edge Function logic: a queued path that is not
// `<owner uuid>/<uuid>.<webp|jpg|png>` never reaches Storage. Imports the function's TypeScript module
// directly, like photo-cleanup.test.mjs. All values are fake.
import { describe, expect, it } from 'vitest'
import { cleanupBatch, isValidPhotoPath } from '../functions/cleanup-photos/cleanup.ts'

const owner = '5d1f0c2e-7a34-4b8e-9c61-0a2b3c4d5e6f'
const file = '9b7e1a40-2c5d-4f3a-8e10-6d7c8b9a0f12'
const good = (extension = 'jpg') => `${owner}/${file}.${extension}`

describe('isValidPhotoPath', () => {
  it.each(['webp', 'jpg', 'png'])('accepts a .%s path', (extension) => {
    expect(isValidPhotoPath(good(extension))).toBe(true)
  })

  it.each([
    ['a parent segment', `${owner}/../${owner}/${file}.jpg`],
    ['a parent segment as the owner', `../${file}.jpg`],
    ['a nested folder', `${owner}/nested/${file}.jpg`],
    ['a leading slash', `/${good()}`],
    ['a leading folder', `other/${good()}`],
    ['a plain file name', `${owner}/photo.jpg`],
    ['an upper-case uuid', `${owner}/${file.toUpperCase()}.jpg`],
    ['an unknown extension', `${owner}/${file}.gif`],
    ['a double extension', `${owner}/${file}.jpg.exe`],
    ['no extension', `${owner}/${file}`],
    ['a trailing newline', `${good()}\n`],
    ['an empty string', ''],
    ['a backslash', `${owner}\\${file}.jpg`],
  ])('refuses %s', (_label, path) => {
    expect(isValidPhotoPath(path)).toBe(false)
  })

  it('refuses anything that is not a string', () => {
    for (const value of [null, undefined, 7, {}, ['a']]) expect(isValidPhotoPath(value)).toBe(false)
  })
})

describe('cleanupBatch with a mixed queue', () => {
  function fakeStore(paths) {
    const state = { queue: [...paths], removed: [], forgotten: [] }
    return {
      state,
      queuedPaths: async () => [...state.queue],
      removeFiles: async (group) => void state.removed.push(...group),
      forgetQueued: async (group) => {
        state.forgotten.push(...group)
        state.queue = state.queue.filter((path) => !group.includes(path))
      },
    }
  }

  it('removes the valid paths, drops the others without sending them to Storage, and counts them', async () => {
    const bad = [`${owner}/../x.jpg`, 'photo.jpg', `${owner}/nested/${file}.jpg`]
    const store = fakeStore([bad[0], good(), bad[1], good('png'), bad[2]])
    const result = await cleanupBatch(store)
    expect(result).toEqual({ removed: 2, refused: 3 })
    expect(store.state.removed).toEqual([good(), good('png')])
    expect(store.state.forgotten.sort()).toEqual([...bad, good(), good('png')].sort())
    expect(store.state.queue).toEqual([])
  })

  it('reports nothing refused for a clean queue and for an empty one', async () => {
    expect(await cleanupBatch(fakeStore([good()]))).toEqual({ removed: 1, refused: 0 })
    expect(await cleanupBatch(fakeStore([]))).toEqual({ removed: 0, refused: 0 })
  })

  it('never sends a refused path to Storage even when the removal of the others fails', async () => {
    const store = fakeStore([`${owner}/../x.jpg`, good()])
    store.removeFiles = async (group) => {
      store.state.removed.push(...group)
      throw new Error('storage down')
    }
    await expect(cleanupBatch(store)).rejects.toThrow('storage down')
    expect(store.state.removed).toEqual([good()])
    expect(store.state.queue).toEqual([good()])
  })
})
