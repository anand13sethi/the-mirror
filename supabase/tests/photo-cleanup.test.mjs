// @vitest-environment node
// Tests for the photo cleanup (20261216120000_photo_cleanup.sql) and the cleanup logic that the
// cleanup-photos Edge Function runs. The database part runs on PGlite like the other database tests;
// the logic part imports the function's TypeScript module directly. All names are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  BATCH_SIZE,
  PHOTO_BUCKET,
  PHOTO_BUCKETS,
  PROGRESS_PHOTO_BUCKET,
  cleanupBatch,
  cleanupBuckets,
  secretMatches,
} from '../functions/cleanup-photos/cleanup.ts'
import {
  asService,
  asUser,
  createDatabase,
  createUser,
  makeMember,
  photoPath,
  resetData,
  rowsAs,
} from './harness.mjs'

const PERMISSION = /permission denied/

let db
let alice
let bob

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  await db.query('delete from public.photo_removals')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
})

/** A Showing Off post with a photo, written as its author. Returns the post id. */
async function photoPost(author) {
  const path = photoPath(author)
  const result = await asUser(
    db,
    author,
    `insert into public.posts (author_id, kind, showing_off_category, photo_path)
     values ($1, 'showing_off', 'hair', $2) returning id`,
    [author, path],
  )
  return { id: result.rows[0].id, path }
}

const queued = async () =>
  (await db.query('select path from public.photo_removals order by path')).rows.map((r) => r.path)

describe('queueing photos for removal', () => {
  it('queues the photo when its author deletes the post', async () => {
    const post = await photoPost(alice)
    await asUser(db, alice, 'delete from public.posts where id = $1', [post.id])
    expect(await queued()).toEqual([post.path])
  })

  it('queues the photo when the post is removed by the nightly purge', async () => {
    const post = await photoPost(alice)
    await db.query(
      `update public.posts set created_at = '2025-01-01T09:00:00+05:30' where id = $1`,
      [post.id],
    )
    await db.query(`select public.purge_expired_history('2026-12-16'::date)`)
    expect(await queued()).toEqual([post.path])
  })

  it('queues nothing for a post without a photo', async () => {
    await asUser(
      db,
      alice,
      `insert into public.posts (author_id, kind, update_category, body)
       values ($1, 'update', 'workout', 'Ran five kilometres')`,
      [alice],
    )
    await asUser(db, alice, 'delete from public.posts where author_id = $1', [alice])
    expect(await queued()).toEqual([])
  })

  it('queues a path once, even if it is queued twice', async () => {
    const post = await photoPost(alice)
    await db.query('insert into public.photo_removals (path) values ($1) on conflict do nothing', [
      post.path,
    ])
    await asUser(db, alice, 'delete from public.posts where id = $1', [post.id])
    expect(await queued()).toEqual([post.path])
  })

  it('queues the photo when the author account is deleted', async () => {
    const post = await photoPost(bob)
    await db.query('delete from auth.users where id = $1', [bob])
    expect(await queued()).toEqual([post.path])
  })
})

describe('who can see the queue', () => {
  it('lets no signed-in member read or change it', async () => {
    await photoPost(alice)
    await expect(rowsAs(db, bob, 'select path from public.photo_removals')).rejects.toThrow(
      PERMISSION,
    )
    await expect(
      asUser(db, bob, `insert into public.photo_removals (path) values ('x')`),
    ).rejects.toThrow(PERMISSION)
  })

  it('gives the table no client grant at all', async () => {
    const { rows } = await db.query(
      `select grantee, privilege_type from information_schema.role_table_grants
       where table_name = 'photo_removals' and grantee in ('anon', 'authenticated')`,
    )
    expect(rows).toEqual([])
  })
})

// The statements of supabase/functions/cleanup-photos/index.ts (`storeFor`), as the service role.
describe('what the cleanup-photos function may do', () => {
  it('reads the oldest queued paths of a bucket and forgets the ones it removed', async () => {
    const post = await photoPost(alice)
    await asUser(db, alice, 'delete from public.posts where id = $1', [post.id])
    const { rows } = await asService(
      db,
      `select path from public.photo_removals where bucket = $1 order by queued_at asc limit 10`,
      [PHOTO_BUCKET],
    )
    expect(rows).toEqual([{ path: post.path }])
    await asService(db, 'delete from public.photo_removals where bucket = $1 and path = any($2)', [
      PHOTO_BUCKET,
      [post.path],
    ])
    expect(await queued()).toEqual([])
  })

  it('cannot queue a path itself', async () => {
    await expect(
      asService(db, `insert into public.photo_removals (path) values ('x')`),
    ).rejects.toThrow(PERMISSION)
  })
})

describe('the cleanup logic', () => {
  const owner = '5d1f0c2e-7a34-4b8e-9c61-0a2b3c4d5e6f'
  /** The nth valid queued path: the cleanup refuses anything that is not `<uuid>/<uuid>.jpg`. */
  const path = (n) => `${owner}/${String(n).padStart(8, '0')}-2c5d-4f3a-8e10-6d7c8b9a0f12.jpg`

  /** A store that records what it was asked to do, with the queue as a list. */
  function storeWith(paths, { failRemove = false } = {}) {
    const queue = [...paths]
    const calls = { removed: [], forgotten: [] }
    return {
      calls,
      queue,
      store: {
        queuedPaths: async (limit) => queue.slice(0, limit),
        removeFiles: async (files) => {
          if (failRemove) throw new Error('storage is down')
          calls.removed.push(...files)
        },
        forgetQueued: async (files) => {
          calls.forgotten.push(...files)
          for (const file of files) queue.splice(queue.indexOf(file), 1)
        },
      },
    }
  }

  it('removes the files and then forgets them', async () => {
    const { store, calls } = storeWith([path(1), path(2)])
    expect(await cleanupBatch(store)).toEqual({ removed: 2, refused: 0 })
    expect(calls.removed).toEqual([path(1), path(2)])
    expect(calls.forgotten).toEqual([path(1), path(2)])
  })

  it('does nothing and succeeds on an empty queue', async () => {
    const { store, calls } = storeWith([])
    expect(await cleanupBatch(store)).toEqual({ removed: 0, refused: 0 })
    expect(calls.removed).toEqual([])
  })

  it('keeps the record when the file cannot be removed, so the next run tries again', async () => {
    const { store, calls, queue } = storeWith([path(1)], { failRemove: true })
    await expect(cleanupBatch(store)).rejects.toThrow('storage is down')
    expect(calls.forgotten).toEqual([])
    expect(queue).toEqual([path(1)])
  })

  it('handles at most one batch per run', async () => {
    const many = Array.from({ length: BATCH_SIZE + 5 }, (_, i) => path(i))
    const { store } = storeWith(many)
    expect((await cleanupBatch(store)).removed).toBe(BATCH_SIZE)
  })

  it('removes and forgets in groups, so a long queue never builds one huge request', async () => {
    const many = Array.from({ length: 250 }, (_, i) => path(i))
    const { store, calls } = storeWith(many)
    const seen = { removeSizes: [], forgetSizes: [] }
    const removeFiles = store.removeFiles
    store.removeFiles = async (files) => {
      seen.removeSizes.push(files.length)
      await removeFiles(files)
    }
    const forgetQueued = store.forgetQueued
    store.forgetQueued = async (files) => {
      seen.forgetSizes.push(files.length)
      await forgetQueued(files)
    }
    expect(await cleanupBatch(store)).toEqual({ removed: 250, refused: 0 })
    expect(seen.removeSizes).toEqual([100, 100, 50])
    expect(seen.forgetSizes).toEqual([100, 100, 50])
    expect(calls.forgotten).toHaveLength(250)
  })

  it('keeps the groups already removed when a later group fails', async () => {
    const many = Array.from({ length: 150 }, (_, i) => path(i))
    const { store, calls, queue } = storeWith(many)
    let removeCalls = 0
    const removeFiles = store.removeFiles
    store.removeFiles = async (files) => {
      removeCalls += 1
      if (removeCalls === 2) throw new Error('storage is down')
      await removeFiles(files)
    }
    await expect(cleanupBatch(store)).rejects.toThrow('storage is down')
    expect(calls.forgotten).toHaveLength(100)
    expect(queue).toHaveLength(50)
  })

  it('works on the post photo bucket and the progress photo bucket', () => {
    expect(PHOTO_BUCKET).toBe('post-photos')
    expect(PROGRESS_PHOTO_BUCKET).toBe('progress-photos')
    expect(PHOTO_BUCKETS).toEqual([PHOTO_BUCKET, PROGRESS_PHOTO_BUCKET])
  })

  it('cleans each bucket through its own queue, and refuses a bad path in either', async () => {
    const posts = storeWith([path(1), `${owner}/../other.jpg`])
    const progress = storeWith([path(2), 'progress/not-a-photo.jpg'])
    const stores = { [PHOTO_BUCKET]: posts, [PROGRESS_PHOTO_BUCKET]: progress }
    expect(await cleanupBuckets((bucket) => stores[bucket].store)).toEqual({
      removed: 2,
      refused: 2,
    })
    expect(posts.calls.removed).toEqual([path(1)])
    expect(progress.calls.removed).toEqual([path(2)])
    expect(posts.queue).toEqual([])
    expect(progress.queue).toEqual([])
  })

  it('names only buckets the removal queue accepts', async () => {
    for (const [i, bucket] of PHOTO_BUCKETS.entries()) {
      await db.query('insert into public.photo_removals (path, bucket) values ($1, $2)', [
        path(100 + i),
        bucket,
      ])
    }
    await expect(
      db.query('insert into public.photo_removals (path, bucket) values ($1, $2)', [
        path(200),
        'other',
      ]),
    ).rejects.toThrow(/violates check constraint/)
  })
})

describe('the shared secret', () => {
  it('matches only the exact secret', () => {
    expect(secretMatches('s3cret-value', 's3cret-value')).toBe(true)
    expect(secretMatches('s3cret-valuE', 's3cret-value')).toBe(false)
    expect(secretMatches('s3cret', 's3cret-value')).toBe(false)
    expect(secretMatches('s3cret-value-and-more', 's3cret-value')).toBe(false)
  })

  it('refuses every call when no secret is set, or none was sent', () => {
    expect(secretMatches('anything', undefined)).toBe(false)
    expect(secretMatches('', undefined)).toBe(false)
    expect(secretMatches(null, 's3cret-value')).toBe(false)
    expect(secretMatches('', '')).toBe(false)
  })
})
