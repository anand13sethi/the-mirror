// @vitest-environment node
// Tests for the peer ratings migration (20261215190000_peer_ratings.sql), run against PGlite with the
// same harness as rls.test.mjs: real `authenticated` and `anon` roles, JWT claims, no Docker, no
// network. All names and addresses are fake.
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
const CHECK = /violates check constraint/
const NOT_MEMBER = /only a member/
const NOT_SEE = /only members and admins/
const OWN = /cannot rate your own post/
const NOT_SHOWING = /only a Showing Off post/
const RANGE = /from 1 to 5/
const LIMIT = /from 1 to 50/

let db
let alice // member
let bob // member
let cara // member
let dana // signed in, not a member
let ghost // admin, not a member

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  cara = await createUser(db, { name: 'Cara', email: 'cara.fake@example.test' })
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeMember(db, cara)
  await makeAdmin(db, ghost)
})

/** A Showing Off post by its author (a member). Returns the post id. */
async function showingOff(author) {
  const result = await asUser(
    db,
    author,
    `insert into public.posts (author_id, kind, showing_off_category, photo_path)
     values ($1, 'showing_off', 'hair', $2) returning id`,
    [author, photoPath(author)],
  )
  return result.rows[0].id
}

/** An Update post by its author. Returns the post id. */
async function update(author, body = 'Ran five kilometres') {
  const result = await asUser(
    db,
    author,
    `insert into public.posts (author_id, kind, update_category, body)
     values ($1, 'update', 'workout', $2) returning id`,
    [author, body],
  )
  return result.rows[0].id
}

const rate = (user, post, face, hair, presentation) =>
  asUser(db, user, 'select public.rate_post($1, $2, $3, $4)', [post, face, hair, presentation])

/** The summary for some posts, as `user` reads it. `ids` is a uuid[] literal built from the list. */
const summary = (user, ids) =>
  rowsAs(db, user, 'select * from public.post_ratings_for($1::uuid[]) order by post_id', [
    `{${ids.join(',')}}`,
  ])

const pending = (user, limit) =>
  limit === undefined
    ? rowsAs(db, user, 'select * from public.pending_ratings()')
    : rowsAs(db, user, 'select * from public.pending_ratings($1)', [limit])

const storedRatings = async (post) =>
  (
    await db.query(
      'select rater_id, face_skin, hair, presentation from public.post_ratings where post_id = $1 order by rater_id',
      [post],
    )
  ).rows

describe('rating a Showing Off post', () => {
  it('lets a member rate another member’s Showing Off post', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    expect(await storedRatings(post)).toEqual([
      { rater_id: bob, face_skin: 4, hair: 3, presentation: 5 },
    ])
  })

  it('rejects rating a post that is not Showing Off', async () => {
    const plain = await update(alice)
    await expect(rate(bob, plain, 3, 3, 3)).rejects.toThrow(NOT_SHOWING)
    expect(await storedRatings(plain)).toEqual([])
  })

  it('rejects rating your own post', async () => {
    const post = await showingOff(alice)
    await expect(rate(alice, post, 5, 5, 5)).rejects.toThrow(OWN)
    expect(await storedRatings(post)).toEqual([])
  })

  it('rejects an unknown post', async () => {
    await expect(rate(bob, '00000000-0000-4000-8000-000000000000', 3, 3, 3)).rejects.toThrow(
      NOT_SHOWING,
    )
  })

  it('keeps the trigger rules even when the function is bypassed (as the database owner)', async () => {
    const post = await showingOff(alice)
    const plain = await update(alice)
    await expect(
      db.query(
        'insert into public.post_ratings (post_id, rater_id, face_skin, hair, presentation) values ($1, $2, 3, 3, 3)',
        [plain, bob],
      ),
    ).rejects.toThrow(NOT_SHOWING)
    await expect(
      db.query(
        'insert into public.post_ratings (post_id, rater_id, face_skin, hair, presentation) values ($1, $2, 3, 3, 3)',
        [post, alice],
      ),
    ).rejects.toThrow(OWN)
    await expect(
      db.query(
        'insert into public.post_ratings (post_id, rater_id, face_skin, hair, presentation) values ($1, $2, 3, 3, 3)',
        [post, dana],
      ),
    ).rejects.toThrow(NOT_MEMBER)
    await expect(
      db.query(
        'insert into public.post_ratings (post_id, rater_id, face_skin, hair, presentation) values ($1, $2, 3, 3, 3)',
        [post, ghost],
      ),
    ).rejects.toThrow(NOT_MEMBER)
  })

  it('refuses a non-member and the Ghost, who cannot rate', async () => {
    const post = await showingOff(alice)
    await expect(rate(dana, post, 3, 3, 3)).rejects.toThrow(NOT_MEMBER)
    await expect(rate(ghost, post, 3, 3, 3)).rejects.toThrow(NOT_MEMBER)
    expect(await storedRatings(post)).toEqual([])
  })

  it('rejects any score outside 1 to 5, including blanks', async () => {
    const post = await showingOff(alice)
    for (const bad of [0, 6, -1, null]) {
      await expect(rate(bob, post, bad, 3, 3)).rejects.toThrow(RANGE)
      await expect(rate(bob, post, 3, bad, 3)).rejects.toThrow(RANGE)
      await expect(rate(bob, post, 3, 3, bad)).rejects.toThrow(RANGE)
    }
    await expect(
      db.query(
        'insert into public.post_ratings (post_id, rater_id, face_skin, hair, presentation) values ($1, $2, 6, 3, 3)',
        [post, bob],
      ),
    ).rejects.toThrow(CHECK)
    expect(await storedRatings(post)).toEqual([])
  })

  it('updates the rater’s own row on a second call, without adding a rater', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    // Both calls can land in the same millisecond, so the first one is moved back a second.
    await db.query(
      `update public.post_ratings set updated_at = updated_at - interval '1 second' where post_id = $1`,
      [post],
    )
    const first = (
      await db.query('select created_at, updated_at from public.post_ratings where post_id = $1', [
        post,
      ])
    ).rows[0]
    await rate(bob, post, 2, 2, 2)
    const rows = await storedRatings(post)
    expect(rows).toEqual([{ rater_id: bob, face_skin: 2, hair: 2, presentation: 2 }])
    const second = (
      await db.query('select created_at, updated_at from public.post_ratings where post_id = $1', [
        post,
      ])
    ).rows[0]
    expect(second.created_at).toEqual(first.created_at)
    expect(second.updated_at.getTime()).toBeGreaterThan(first.updated_at.getTime())
    const [row] = await summary(bob, [post])
    expect(row.rated_count).toBe(1)
    expect(Number(row.average_face_skin)).toBe(2)
  })

  it('lets a rater change their rating at any time, until the post is gone', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 5, 5, 5)
    await rate(bob, post, 1, 1, 1)
    await rate(bob, post, 3, 4, 2)
    const [row] = await summary(bob, [post])
    expect([row.my_face_skin, row.my_hair, row.my_presentation]).toEqual([3, 4, 2])
  })
})

describe('reading the summary', () => {
  it('gives the averages, the overall and the counts for two raters', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    await rate(cara, post, 2, 5, 4)
    const [row] = await summary(alice, [post])
    expect(Number(row.average_face_skin)).toBe(3)
    expect(Number(row.average_hair)).toBe(4)
    expect(Number(row.average_presentation)).toBe(4.5)
    // Mean of the three category averages: (3 + 4 + 4.5) / 3 = 3.83, rounded to one decimal.
    expect(Number(row.overall)).toBe(3.8)
    expect(row.rated_count).toBe(2)
    // Alice, Bob and Cara are the current members; the Ghost is not a member.
    expect(row.member_count).toBe(3)
  })

  it('returns null averages and an empty list when nobody has rated', async () => {
    const post = await showingOff(alice)
    const [row] = await summary(bob, [post])
    expect(row).toMatchObject({
      post_id: post,
      rated_count: 0,
      member_count: 3,
      average_face_skin: null,
      average_hair: null,
      average_presentation: null,
      overall: null,
      my_face_skin: null,
      my_hair: null,
      my_presentation: null,
      raters: [],
    })
  })

  it('returns no row for a post that is not Showing Off or does not exist', async () => {
    const plain = await update(alice)
    const rows = await summary(bob, [plain, '00000000-0000-4000-8000-000000000000'])
    expect(rows).toEqual([])
  })

  it('returns the caller’s own scores, and nothing for an author or the Ghost', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    await rate(cara, post, 2, 5, 4)
    const [asBob] = await summary(bob, [post])
    expect([asBob.my_face_skin, asBob.my_hair, asBob.my_presentation]).toEqual([4, 3, 5])
    const [asCara] = await summary(cara, [post])
    expect([asCara.my_face_skin, asCara.my_hair, asCara.my_presentation]).toEqual([2, 5, 4])
    const [asAuthor] = await summary(alice, [post])
    expect(asAuthor.my_face_skin).toBeNull()
    const [asGhost] = await summary(ghost, [post])
    expect(asGhost.my_face_skin).toBeNull()
    expect(Number(asGhost.average_hair)).toBe(4)
  })

  it('lets the Ghost read the summary, read only', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    const [row] = await summary(ghost, [post])
    expect(row.rated_count).toBe(1)
    await expect(rate(ghost, post, 1, 1, 1)).rejects.toThrow(NOT_MEMBER)
  })

  it('attributes each rating by display name, with the three scores, and no email', async () => {
    const post = await showingOff(alice)
    await rate(cara, post, 2, 5, 4)
    await rate(bob, post, 4, 3, 5)
    const [row] = await summary(alice, [post])
    expect(row.raters).toEqual([
      { display_name: 'Bob', face_skin: 4, hair: 3, presentation: 5 },
      { display_name: 'Cara', face_skin: 2, hair: 5, presentation: 4 },
    ])
    const text = JSON.stringify(row)
    expect(text).not.toMatch(/@/)
    expect(text).not.toMatch(/example\.test/)
    expect(Object.keys(row.raters[0]).sort()).toEqual([
      'display_name',
      'face_skin',
      'hair',
      'presentation',
    ])
  })

  it('counts only current members: a former member’s rating is not shown or counted', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    await rate(cara, post, 2, 5, 4)
    await db.query('delete from public.memberships where user_id = $1', [cara])
    const [row] = await summary(alice, [post])
    expect(row.rated_count).toBe(1)
    expect(row.member_count).toBe(2)
    expect(row.raters).toEqual([{ display_name: 'Bob', face_skin: 4, hair: 3, presentation: 5 }])
    expect(Number(row.average_face_skin)).toBe(4)
  })

  it('refuses non-members and visitors', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    await expect(summary(dana, [post])).rejects.toThrow(NOT_SEE)
    await expect(
      asAnon(db, `select * from public.post_ratings_for('{${post}}'::uuid[])`),
    ).rejects.toThrow(DENIED)
  })

  it('denies direct reads of the table to every signed-in user', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    for (const user of [alice, bob, dana, ghost]) {
      await expect(asUser(db, user, 'select * from public.post_ratings')).rejects.toThrow(DENIED)
    }
  })
})

describe('clients cannot write the table directly', () => {
  it('denies insert, update, delete and select to signed-in users', async () => {
    const post = await showingOff(alice)
    await rate(bob, post, 4, 3, 5)
    for (const user of [alice, bob, cara, dana, ghost]) {
      await expect(
        asUser(
          db,
          user,
          'insert into public.post_ratings (post_id, rater_id, face_skin, hair, presentation) values ($1, $2, 3, 3, 3)',
          [post, user],
        ),
      ).rejects.toThrow(DENIED)
      await expect(
        asUser(db, user, 'update public.post_ratings set face_skin = 5'),
      ).rejects.toThrow(DENIED)
      await expect(asUser(db, user, 'delete from public.post_ratings')).rejects.toThrow(DENIED)
    }
  })

  it('gives visitors nothing at all', async () => {
    const post = await showingOff(alice)
    await expect(asAnon(db, 'select * from public.post_ratings')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select public.rate_post($1, 3, 3, 3)', [post])).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select * from public.pending_ratings()')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select public.pending_ratings(1)')).rejects.toThrow(DENIED)
  })

  it('grants the three functions to signed-in users only, and none to visitors', async () => {
    const { rows } = await db.query(`
      select p.proname,
        has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as signed_in
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('rate_post', 'post_ratings_for', 'pending_ratings', 'post_ratings_guard')
      order by p.proname`)
    expect(rows).toEqual([
      { proname: 'pending_ratings', anon: false, signed_in: true },
      { proname: 'post_ratings_for', anon: false, signed_in: true },
      { proname: 'post_ratings_guard', anon: false, signed_in: false },
      { proname: 'rate_post', anon: false, signed_in: true },
    ])
  })
})

describe('pending ratings', () => {
  let oldest
  let middle
  let newest
  let plainUpdate
  let bobsPost

  beforeEach(async () => {
    oldest = await showingOff(alice)
    middle = await showingOff(alice)
    newest = await showingOff(alice)
    plainUpdate = await update(alice)
    bobsPost = await showingOff(bob)
    // Give the posts known times so the order does not depend on how fast the test runs.
    const times = { [oldest]: '2026-12-10', [middle]: '2026-12-11', [newest]: '2026-12-12' }
    for (const [id, day] of Object.entries(times)) {
      await db.query('update public.posts set created_at = $2 where id = $1', [id, day])
    }
    await db.query(`update public.posts set created_at = '2026-12-13' where id = $1`, [plainUpdate])
    await db.query(`update public.posts set created_at = '2026-12-14' where id = $1`, [bobsPost])
  })

  it('lists Showing Off posts newest first, without the caller’s own and without the rated ones', async () => {
    await rate(bob, newest, 3, 3, 3)
    const rows = await pending(bob)
    expect(rows.map((row) => row.post_id)).toEqual([middle, oldest])
    expect(rows[0]).toEqual({
      post_id: middle,
      author_name: 'Alice',
      created_at: expect.any(Date),
    })
  })

  it('leaves out posts that are not Showing Off', async () => {
    const rows = await pending(bob)
    expect(rows.map((row) => row.post_id)).not.toContain(plainUpdate)
  })

  it('leaves out the caller’s own posts, so an author sees only the others’ posts to rate', async () => {
    const rows = await pending(alice)
    expect(rows.map((row) => row.post_id)).toEqual([bobsPost])
  })

  it('respects the limit, which defaults to five', async () => {
    expect(await pending(alice, 1)).toHaveLength(1)
    expect((await pending(bob, 1)).map((row) => row.post_id)).toEqual([newest])
    expect(await pending(bob)).toHaveLength(3)
    await expect(pending(bob, 0)).rejects.toThrow(LIMIT)
    await expect(pending(bob, 51)).rejects.toThrow(LIMIT)
    await expect(pending(bob, null)).rejects.toThrow(LIMIT)
  })

  it('is for members only: a non-member and the Ghost get an error', async () => {
    await expect(pending(dana)).rejects.toThrow(NOT_MEMBER)
    await expect(pending(ghost)).rejects.toThrow(NOT_MEMBER)
  })
})
