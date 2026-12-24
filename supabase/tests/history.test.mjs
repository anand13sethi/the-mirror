// @vitest-environment node
// Tests for the history and alerts migration (20261216100000_history_and_alerts.sql): sleep hours,
// the rating notification, the weekly report notification and the one-year retention purge. Run
// against PGlite with the same harness as the other database tests. All names and addresses are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asUser,
  createDatabase,
  createUser,
  makeMember,
  photoPath,
  resetData,
  rowsAs,
} from './harness.mjs'

const PERMISSION = /permission denied/
const CHECK = /violates check constraint/

// A fixed "today" for the purge, so the one-year boundary is exact. The cutoff is 2025-12-16.
const TODAY = '2026-12-16'

let db
let alice
let bob
let cara
let dana // signed in, not a member

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  // Weekly reports are not tied to a user, so resetData does not clear them.
  await admin('delete from public.weekly_reports')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  cara = await createUser(db, { name: 'Cara', email: 'cara.fake@example.test' })
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeMember(db, cara)
})

/** Writes as the database owner, so tests can set dates the app would not allow. */
const admin = (sql, params) => db.query(sql, params)

/** A Showing Off post by a member, written as the member. Returns the post id. */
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

const rate = (user, post) =>
  asUser(db, user, 'select public.rate_post($1, $2, $3, $4)', [post, 4, 4, 4])

// New-post rows are left out: they come from posts, not from ratings.
const notificationsFor = (user) =>
  rowsAs(
    db,
    user,
    "select kind, actor_id, subject_id, read_at from public.notifications where kind <> 'post'",
  )

describe('sleep hours', () => {
  it('accepts zero, a fraction and a long day, not only 0 to 24', async () => {
    await admin(
      `insert into public.daily_checkins (user_id, day, sleep_hours) values
         ($1, '2026-12-01', 0), ($1, '2026-12-02', 6.5), ($1, '2026-12-03', 25), ($1, '2026-12-04', 99.99)`,
      [alice],
    )
    const { rows } = await admin(
      'select sleep_hours from public.daily_checkins where user_id = $1 order by day',
      [alice],
    )
    expect(rows.map((r) => Number(r.sleep_hours))).toEqual([0, 6.5, 25, 99.99])
  })

  it('still refuses negative hours', async () => {
    await expect(
      admin(
        `insert into public.daily_checkins (user_id, day, sleep_hours) values ($1, '2026-12-05', -1)`,
        [alice],
      ),
    ).rejects.toThrow(CHECK)
  })
})

describe('rating notifications', () => {
  it('tells the author once when someone rates the post, and not on a change of rating', async () => {
    const post = await showingOff(alice)
    await rate(bob, post)
    await rate(bob, post) // a second call updates the rating and must not notify again
    const rows = await notificationsFor(alice)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'rating', actor_id: bob, subject_id: post })
  })

  it('tells the author about each different rater', async () => {
    const post = await showingOff(alice)
    await rate(bob, post)
    await rate(cara, post)
    expect(await notificationsFor(alice)).toHaveLength(2)
  })

  it('does not tell the rater, and does not write when the author has turned activity off', async () => {
    const post = await showingOff(alice)
    await admin(
      'insert into public.notification_preferences (user_id, activity, nudges) values ($1, false, true)',
      [alice],
    )
    await rate(bob, post)
    expect(await notificationsFor(alice)).toHaveLength(0)
    expect(await notificationsFor(bob)).toHaveLength(0)
  })

  it('cannot be written by a client directly', async () => {
    await expect(
      asUser(
        db,
        bob,
        `insert into public.notifications (recipient_id, kind) values ($1, 'rating')`,
        [alice],
      ),
    ).rejects.toThrow(PERMISSION)
  })
})

describe('weekly report notifications', () => {
  const MONDAY = '2026-11-02'

  it('tells every current member who has activity on, and skips the others', async () => {
    await admin(
      'insert into public.notification_preferences (user_id, activity, nudges) values ($1, false, true)',
      [bob],
    )
    await admin(
      `insert into public.weekly_reports (week_start, payload) values ($1, '[]'::jsonb)`,
      [MONDAY],
    )
    const kinds = async (user) =>
      (await notificationsFor(user)).map((r) => [r.kind, r.subject_id, r.actor_id])
    expect(await kinds(alice)).toEqual([['weekly_report', null, null]])
    expect(await kinds(cara)).toEqual([['weekly_report', null, null]])
    expect(await kinds(bob)).toEqual([])
  })

  it('does not tell someone who is not a member', async () => {
    await admin(
      `insert into public.weekly_reports (week_start, payload) values ('2026-11-09', '[]'::jsonb)`,
    )
    expect(await notificationsFor(dana)).toEqual([])
  })
})

describe('retention: history older than one year is deleted', () => {
  /** Seeds one old and one recent row of each kind of history, all for alice. */
  async function seed() {
    const oldPost = await admin(
      `insert into public.posts (author_id, kind, update_category, body, created_at)
       values ($1, 'update', 'workout', 'Old', '2025-01-01T09:00:00+05:30') returning id`,
      [alice],
    )
    await admin(
      `insert into public.posts (author_id, kind, update_category, body, created_at)
       values ($1, 'update', 'workout', 'Recent', '2026-12-10T09:00:00+05:30')`,
      [alice],
    )
    await admin(`insert into public.reactions (post_id, user_id, emoji) values ($1, $2, '🔥')`, [
      oldPost.rows[0].id,
      bob,
    ])
    await admin(
      `insert into public.daily_checkins (user_id, day, sleep_hours) values
         ($1, '2025-01-01', 8), ($1, '2026-12-10', 8)`,
      [alice],
    )
    await admin(
      `insert into public.body_checkins (user_id, week_start, weight_kg) values
         ($1, '2025-01-06', 70), ($1, '2026-12-07', 70)`,
      [alice],
    )
    await admin(
      `insert into public.weekly_reports (week_start, payload) values
         ('2025-01-06', '[]'::jsonb), ('2026-12-07', '[]'::jsonb)`,
    )
    await admin(
      `insert into public.notifications (recipient_id, kind, created_at) values
         ($1, 'decision', '2025-01-01T09:00:00+05:30'), ($1, 'decision', '2026-12-10T09:00:00+05:30')`,
      [alice],
    )
    // Two proposals for different people: only one pending proposal per candidate is allowed.
    await admin(
      `insert into public.membership_proposals (candidate_id, created_at) values
         ($1, '2025-01-01T09:00:00+05:30'), ($2, '2026-12-10T09:00:00+05:30')`,
      [bob, dana],
    )
  }

  const count = async (table) =>
    Number((await admin(`select count(*) as n from public.${table}`)).rows[0].n)

  it('removes the old rows and keeps the recent ones, with counts', async () => {
    await seed()
    const { rows } = await admin('select public.purge_expired_history($1::date) as result', [TODAY])
    const result = rows[0].result
    expect(result).toMatchObject({
      posts: 1,
      daily_checkins: 1,
      body_checkins: 1,
      weekly_reports: 1,
      membership_proposals: 1,
      cutoff_day: '2025-12-16',
    })
    // Two posts remain: the recent update, and the check-in post that the trigger made for the recent
    // check-in. The old check-in's post went with the old check-in (by cascade).
    expect(await count('posts')).toBe(2)
    const oldest = await admin('select min(created_at) as oldest from public.posts')
    expect(new Date(oldest.rows[0].oldest) > new Date('2025-12-16T00:00:00+05:30')).toBe(true)
    expect(await count('daily_checkins')).toBe(1)
    expect(await count('body_checkins')).toBe(1)
    expect(await count('weekly_reports')).toBe(1)
    expect(await count('reactions')).toBe(0) // gone with the old post
    // The notifications written by the weekly report trigger and the decision rows: only recent ones remain.
    const remaining = await admin('select created_at from public.notifications')
    expect(
      remaining.rows.every((r) => new Date(r.created_at) > new Date('2025-12-16T00:00:00+05:30')),
    ).toBe(true)
  })

  it('keeps a row exactly one year old and removes the day before', async () => {
    await admin(
      `insert into public.daily_checkins (user_id, day, sleep_hours) values
         ($1, '2025-12-15', 8), ($1, '2025-12-16', 8)`,
      [alice],
    )
    await admin('select public.purge_expired_history($1::date)', [TODAY])
    const days = await admin(
      `select to_char(day, 'YYYY-MM-DD') as day from public.daily_checkins where user_id = $1 order by day`,
      [alice],
    )
    expect(days.rows.map((r) => r.day)).toEqual(['2025-12-16'])
  })

  it('keeps members, profiles and preferences whatever their age', async () => {
    await admin(
      `insert into public.notification_preferences (user_id, activity, nudges) values ($1, false, false)`,
      [alice],
    )
    await admin('select public.purge_expired_history($1::date)', [TODAY])
    expect(await count('memberships')).toBe(3)
    expect(await count('profiles')).toBe(4)
    expect(await count('notification_preferences')).toBe(1)
  })

  it('cannot be run by a client', async () => {
    await expect(asUser(db, alice, 'select public.purge_expired_history()')).rejects.toThrow(
      PERMISSION,
    )
  })
})
