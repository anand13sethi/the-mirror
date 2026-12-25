// @vitest-environment node
// Tests for the private progress photos migration (20261226142000_progress_photos.sql): the bucket
// and the table are owner-only, the Ghost included; the strict path rule; the cleanup queue; and the
// one-year purge. Run against PGlite with the same harness as the other database tests.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asAnon,
  asUser,
  createDatabase,
  createUser,
  makeAdmin,
  makeMember,
  photoPath,
  resetData,
  rowsAs,
} from './harness.mjs'

const DENIED = /permission denied/
const RLS = /row-level security/
const CHECK = /violates check constraint/
const DUPLICATE = /duplicate key/

let db
let alice
let bob
let dana // signed in, not a member
let ghost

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
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeAdmin(db, ghost)
})

const uuid = () => crypto.randomUUID()
const BUCKET = 'progress-photos'

const upload = (user, name, bucket = BUCKET) =>
  asUser(
    db,
    user,
    'insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3) returning id',
    [bucket, name, user],
  )

/** Saves a progress photo row as the user, for the current week unless a week is given. */
const addPhoto = (user, path, week = 'public.week_start(public.ist_today())', owner = user) =>
  asUser(
    db,
    user,
    `insert into public.progress_photos (user_id, week_start, path) values ($1, ${week}, $2) returning id`,
    [owner, path],
  )

const ownPath = (user, ext = 'webp') => `${user}/${uuid()}.${ext}`

describe('the progress-photos bucket', () => {
  it('is private, capped at 5 MB, and limited to jpeg, png and webp', async () => {
    const { rows } = await db.query(
      `select public, file_size_limit::int as limit, allowed_mime_types from storage.buckets where id = $1`,
      [BUCKET],
    )
    expect(rows).toEqual([
      {
        public: false,
        limit: 5 * 1024 * 1024,
        allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
      },
    ])
  })

  it('lets a member upload only <own id>/<uuid>.(webp|jpg|png)', async () => {
    await upload(alice, ownPath(alice, 'webp'))
    await upload(alice, ownPath(alice, 'jpg'))
    await upload(alice, ownPath(alice, 'png'))
  })

  it('refuses any other path: another folder, a plain name, a nested folder, another type, upper case', async () => {
    await expect(upload(alice, ownPath(bob))).rejects.toThrow(RLS)
    await expect(upload(alice, 'one.webp')).rejects.toThrow(RLS)
    await expect(upload(alice, `${alice}/one.webp`)).rejects.toThrow(RLS)
    await expect(upload(alice, `${alice}/nested/${uuid()}.webp`)).rejects.toThrow(RLS)
    await expect(upload(alice, `x/${alice}/${uuid()}.webp`)).rejects.toThrow(RLS)
    await expect(upload(alice, `${alice}/${uuid()}.gif`)).rejects.toThrow(RLS)
    await expect(upload(alice, `${alice}/${uuid()}.webp.exe`)).rejects.toThrow(RLS)
    await expect(upload(alice, `${alice}/${uuid().toUpperCase()}.webp`)).rejects.toThrow(RLS)
  })

  it('refuses uploads from a non-member, from the Ghost, from a visitor, and into other buckets', async () => {
    await expect(upload(dana, ownPath(dana))).rejects.toThrow(RLS)
    await expect(upload(ghost, ownPath(ghost))).rejects.toThrow(RLS)
    await expect(
      asAnon(db, 'insert into storage.objects (bucket_id, name) values ($1, $2)', [
        BUCKET,
        ownPath(alice),
      ]),
    ).rejects.toThrow(RLS)
    await db.exec(`insert into storage.buckets (id, name) values ('other', 'other')`)
    await expect(upload(alice, ownPath(alice), 'other')).rejects.toThrow(RLS)
  })

  it('lets only the owner read a photo: not another member, not the Ghost, not a visitor', async () => {
    const path = ownPath(alice)
    await upload(alice, path)
    const read = (user) =>
      rowsAs(db, user, `select name from storage.objects where bucket_id = '${BUCKET}'`)
    expect(await read(alice)).toEqual([{ name: path }])
    expect(await read(bob)).toEqual([])
    expect(await read(ghost)).toEqual([])
    expect(await read(dana)).toEqual([])
    expect((await asAnon(db, 'select * from storage.objects')).rows).toEqual([])
  })

  it('lets only the owner delete a photo: not another member, and not the Ghost', async () => {
    const path = ownPath(alice)
    await upload(alice, path)
    const remove = (user) => asUser(db, user, `delete from storage.objects where name = '${path}'`)
    expect((await remove(bob)).affectedRows).toBe(0)
    expect((await remove(ghost)).affectedRows).toBe(0)
    expect((await remove(alice)).affectedRows).toBe(1)
  })

  it('has no update policy, so a photo cannot be replaced in place', async () => {
    const path = ownPath(alice)
    await upload(alice, path)
    const result = await asUser(
      db,
      alice,
      `update storage.objects set name = '${ownPath(alice)}' where name = '${path}'`,
    )
    expect(result.affectedRows).toBe(0)
  })

  it('does not change who can read post photos', async () => {
    await db.query(
      `insert into storage.objects (bucket_id, name, owner) values ('post-photos', $1, $2)`,
      [`${alice}/post.jpg`, alice],
    )
    const rows = await rowsAs(
      db,
      ghost,
      `select name from storage.objects where bucket_id = 'post-photos'`,
    )
    expect(rows).toHaveLength(1)
  })
})

describe('the progress_photos table', () => {
  it('lets a member save a photo for this week, and read it back', async () => {
    const path = ownPath(alice)
    await addPhoto(alice, path)
    const rows = await rowsAs(
      db,
      alice,
      'select path, week_start = public.week_start(public.ist_today()) as this_week from public.progress_photos',
    )
    expect(rows).toEqual([{ path, this_week: true }])
  })

  it('shows a photo to its owner only: not another member, not the Ghost, not a visitor', async () => {
    await addPhoto(alice, ownPath(alice))
    expect(await rowsAs(db, bob, 'select * from public.progress_photos')).toEqual([])
    expect(await rowsAs(db, ghost, 'select * from public.progress_photos')).toEqual([])
    expect(await rowsAs(db, dana, 'select * from public.progress_photos')).toEqual([])
    await expect(asAnon(db, 'select * from public.progress_photos')).rejects.toThrow(DENIED)
  })

  it('allows one photo per person per week', async () => {
    await addPhoto(alice, ownPath(alice))
    await expect(addPhoto(alice, ownPath(alice))).rejects.toThrow(DUPLICATE)
    // Somebody else is not affected.
    await addPhoto(bob, ownPath(bob))
  })

  it('refuses a photo for another person, for another week, or from a non-member or the Ghost', async () => {
    await expect(addPhoto(alice, ownPath(bob), undefined, bob)).rejects.toThrow(RLS)
    await expect(
      addPhoto(alice, ownPath(alice), 'public.week_start(public.ist_today()) - 7'),
    ).rejects.toThrow(RLS)
    await expect(addPhoto(dana, ownPath(dana))).rejects.toThrow(RLS)
    await expect(addPhoto(ghost, ownPath(ghost))).rejects.toThrow(RLS)
  })

  it('refuses a path that is not <own id>/<uuid>.(webp|jpg|png)', async () => {
    await expect(addPhoto(alice, ownPath(bob))).rejects.toThrow(CHECK)
    await expect(addPhoto(alice, `${alice}/photo.webp`)).rejects.toThrow(CHECK)
    await expect(addPhoto(alice, `${alice}/${uuid()}.gif`)).rejects.toThrow(CHECK)
    await expect(addPhoto(alice, `${alice}/x/${uuid()}.webp`)).rejects.toThrow(CHECK)
  })

  it('refuses a week that does not start on a Monday', async () => {
    await expect(
      addPhoto(alice, ownPath(alice), 'public.week_start(public.ist_today()) + 1'),
    ).rejects.toThrow()
  })

  it('has no update privilege, so a photo row cannot be changed or moved to someone else', async () => {
    await addPhoto(alice, ownPath(alice))
    await expect(
      asUser(db, alice, 'update public.progress_photos set user_id = $1', [bob]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, alice, `update public.progress_photos set path = '${ownPath(alice)}'`),
    ).rejects.toThrow(DENIED)
  })

  it('lets only the owner delete a row', async () => {
    await addPhoto(alice, ownPath(alice))
    expect((await asUser(db, bob, 'delete from public.progress_photos')).affectedRows).toBe(0)
    expect((await asUser(db, ghost, 'delete from public.progress_photos')).affectedRows).toBe(0)
    expect((await asUser(db, alice, 'delete from public.progress_photos')).affectedRows).toBe(1)
  })
})

describe('removing the file when the entry goes', () => {
  const queued = async () =>
    (await db.query('select path, bucket from public.photo_removals order by path')).rows

  it('queues the file, in its own bucket, when the owner deletes the entry', async () => {
    const path = ownPath(alice)
    await addPhoto(alice, path)
    await asUser(db, alice, 'delete from public.progress_photos')
    expect(await queued()).toEqual([{ path, bucket: BUCKET }])
  })

  it('queues the file when the account is deleted', async () => {
    const path = ownPath(alice)
    await addPhoto(alice, path)
    await db.query('delete from auth.users where id = $1', [alice])
    expect(await queued()).toEqual([{ path, bucket: BUCKET }])
  })

  it('keeps queueing post photos in their own bucket', async () => {
    const path = photoPath(alice)
    const post = await asUser(
      db,
      alice,
      `insert into public.posts (author_id, kind, showing_off_category, photo_path)
       values ($1, 'showing_off', 'hair', $2) returning id`,
      [alice, path],
    )
    await asUser(db, alice, 'delete from public.posts where id = $1', [post.rows[0].id])
    expect(await queued()).toEqual([{ path, bucket: 'post-photos' }])
  })

  it('lets no client read or write the queue', async () => {
    await expect(asUser(db, alice, 'select * from public.photo_removals')).rejects.toThrow(DENIED)
  })
})

describe('the one-year purge', () => {
  const TODAY = '2026-12-16'

  it('removes progress photos older than a year and queues their files, keeping newer ones', async () => {
    const old = ownPath(alice)
    const recent = ownPath(alice)
    await db.query(
      `insert into public.progress_photos (user_id, week_start, path) values
         ($1, '2025-12-08', $2), ($1, '2026-12-14', $3)`,
      [alice, old, recent],
    )
    const { rows } = await db.query('select public.purge_expired_history($1::date) as result', [
      TODAY,
    ])
    // The cutoff is 2025-12-16.
    expect(rows[0].result).toMatchObject({ progress_photos: 1, cutoff_day: '2025-12-16' })
    const left = await db.query('select path from public.progress_photos')
    expect(left.rows).toEqual([{ path: recent }])
    const removals = await db.query('select path, bucket from public.photo_removals')
    expect(removals.rows).toEqual([{ path: old, bucket: BUCKET }])
  })

  it('keeps a photo from the week of the cutoff itself', async () => {
    const path = ownPath(alice)
    await db.query(
      `insert into public.progress_photos (user_id, week_start, path) values ($1, '2025-12-22', $2)`,
      [alice, path],
    )
    await db.query('select public.purge_expired_history($1::date)', [TODAY])
    const left = await db.query('select path from public.progress_photos')
    expect(left.rows).toEqual([{ path }])
  })

  it('is still not callable by a client', async () => {
    await expect(asUser(db, alice, 'select public.purge_expired_history()')).rejects.toThrow(DENIED)
  })
})
