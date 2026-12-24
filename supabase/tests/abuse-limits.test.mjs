// @vitest-environment node
// The limits on spam and storage (20261226112000_abuse_limits.sql): at most 20 posts plus comments per
// person per 10 minutes (error RL429), and at most 10 photo posts per person per IST day (RL430).
// Check-in posts are never counted. All names and emails are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asUser, createDatabase, createUser, makeMember, resetData } from './harness.mjs'

let db
let alice
let bob
let postId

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
  await makeMember(db, alice)
  await makeMember(db, bob)
  const { rows } = await asUser(
    db,
    bob,
    `insert into public.posts (author_id, kind, update_category, body)
     values ($1, 'update', 'general', 'fake post') returning id`,
    [bob],
  )
  postId = rows[0].id
})

const post = (userId, photo = false) =>
  asUser(
    db,
    userId,
    `insert into public.posts (author_id, kind, update_category, body, photo_path)
     values ($1, 'update', 'general', 'fake post', $2)`,
    [userId, photo ? `${userId}/${crypto.randomUUID()}.jpg` : null],
  )

const comment = (userId) =>
  asUser(db, userId, 'insert into public.comments (post_id, author_id, body) values ($1, $2, $3)', [
    postId,
    userId,
    'fake comment',
  ])

describe('posts and comments per 10 minutes', () => {
  it('allows twenty posts and refuses the twenty-first with a recognisable error', async () => {
    for (let i = 0; i < 20; i += 1) await post(alice)
    await expect(post(alice)).rejects.toMatchObject({ code: 'RL429' })
    await expect(post(alice)).rejects.toThrow(/too many posts and comments/)
  })

  it('counts posts and comments together', async () => {
    for (let i = 0; i < 12; i += 1) await post(alice)
    for (let i = 0; i < 8; i += 1) await comment(alice)
    await expect(comment(alice)).rejects.toMatchObject({ code: 'RL429' })
    await expect(post(alice)).rejects.toMatchObject({ code: 'RL429' })
  })

  it('counts each person on their own', async () => {
    for (let i = 0; i < 20; i += 1) await comment(alice)
    await expect(comment(alice)).rejects.toMatchObject({ code: 'RL429' })
    await comment(bob)
  })

  it('forgets what is older than ten minutes', async () => {
    for (let i = 0; i < 20; i += 1) await comment(alice)
    await db.query(
      `update public.comments set created_at = now() - interval '11 minutes' where author_id = $1`,
      [alice],
    )
    await comment(alice)
  })

  it('never counts or refuses a check-in post', async () => {
    for (let i = 0; i < 20; i += 1) await post(alice)
    await asUser(
      db,
      alice,
      'insert into public.daily_checkins (user_id, workout) values ($1, true)',
      [alice],
    )
    const { rows } = await db.query(
      `select count(*)::int as n from public.posts where kind = 'checkin'`,
    )
    expect(rows[0].n).toBe(1)
    // The check-in post does not use up the person's allowance either.
    await db.query(
      `update public.posts set created_at = now() - interval '11 minutes'
       where author_id = $1 and kind <> 'checkin'`,
      [alice],
    )
    for (let i = 0; i < 20; i += 1) await post(alice)
  })
})

describe('photo posts per day', () => {
  it('allows ten photo posts a day and refuses the eleventh', async () => {
    for (let i = 0; i < 10; i += 1) await post(alice, true)
    await expect(post(alice, true)).rejects.toMatchObject({ code: 'RL430' })
    await expect(post(alice, true)).rejects.toThrow(/too many photo posts/)
  })

  it('does not count text posts, other people, or other days', async () => {
    for (let i = 0; i < 10; i += 1) await post(alice, true)
    await post(alice)
    await post(bob, true)
    await db.query(
      `update public.posts set created_at = now() - interval '2 days' where author_id = $1`,
      [alice],
    )
    await post(alice, true)
  })

  it('counts a showing-off post, which always has a photo', async () => {
    for (let i = 0; i < 9; i += 1) await post(alice, true)
    await asUser(
      db,
      alice,
      `insert into public.posts (author_id, kind, showing_off_category, photo_path)
       values ($1, 'showing_off', 'face_skin', $2)`,
      [alice, `${alice}/showing-off.jpg`],
    )
    await expect(post(alice, true)).rejects.toMatchObject({ code: 'RL430' })
  })
})
