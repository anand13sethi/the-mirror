// @vitest-environment node
// A saved daily check-in posts to the group, and that post notifies every other member (D-41 as
// reversed by D-50: the owner wants the group to feel what everyone is doing). This locks the
// behaviour in. All names and emails are fake. Runs on PGlite like the other database tests.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asUser,
  createDatabase,
  createUser,
  makeAdmin,
  makeMember,
  resetData,
  rowsAs,
} from './harness.mjs'

let db
let alice
let bob
let cara
let ghost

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
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeMember(db, cara)
  await makeAdmin(db, ghost)
})

const checkIn = (userId) =>
  asUser(
    db,
    userId,
    `insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k)
     values ($1, 7.5, true, 9)`,
    [userId],
  )

describe('a check-in notifies the group', () => {
  it('tells every other member, with the person who checked in as the actor', async () => {
    await checkIn(alice)
    const { rows: post } = await db.query(`select id from public.posts where kind = 'checkin'`)
    expect(post).toHaveLength(1)
    const { rows } = await db.query(
      `select recipient_id, kind, actor_id, subject_id from public.notifications order by recipient_id`,
    )
    expect(rows.map((row) => row.recipient_id).sort()).toEqual([bob, cara].sort())
    for (const row of rows) {
      expect(row).toMatchObject({ kind: 'post', actor_id: alice, subject_id: post[0].id })
    }
  })

  it('shows the others the actor by display name, and nothing about the check-in numbers', async () => {
    await checkIn(alice)
    const list = await rowsAs(db, bob, 'select * from public.notification_list()')
    expect(list).toHaveLength(1)
    expect(list[0].actor_name).toBe('Alice')
    expect(Object.keys(list[0]).sort()).toEqual(
      ['actor_id', 'actor_name', 'created_at', 'id', 'kind', 'read_at', 'subject_id'].sort(),
    )
  })

  it('does not tell the person who checked in, the Ghost, or a member with Activity off', async () => {
    await db.query(
      'insert into public.notification_preferences (user_id, activity) values ($1, false)',
      [cara],
    )
    await checkIn(alice)
    const { rows } = await db.query('select recipient_id from public.notifications')
    expect(rows.map((row) => row.recipient_id)).toEqual([bob])
  })
})
