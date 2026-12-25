// @vitest-environment node
// Tests for the Progress reads (20261226141000_progress_reads.sql: own_report_weeks and
// my_received_ratings) and for export_my_data (20261226143000_export_my_data.sql). The point of all
// three: they return the caller's own data and nothing private about anyone else. Run against
// PGlite with the same harness as the other database tests. All names and addresses are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asAnon,
  asUser,
  createDatabase,
  createUser,
  makeAdmin,
  makeMember,
  resetData,
  rowsAs,
} from './harness.mjs'

const DENIED = /permission denied/
const NOT_MEMBER = /only a member/
const LIMIT = /the limit must be/

let db
let alice
let bob
let cara
let dana // signed in, not a member
let ghost

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

const q = (sql, params) => db.query(sql, params)

beforeEach(async () => {
  await resetData(db)
  await q('truncate public.weekly_reports')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  cara = await createUser(db, { name: 'Cara', email: 'cara.fake@example.test' })
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  for (const user of [alice, bob, cara]) await makeMember(db, user)
  await makeAdmin(db, ghost)
})

const line = (userId, name, sleep, workout, steps, streak) => ({
  user_id: userId,
  display_name: name,
  sleep_days: sleep,
  workout_days: workout,
  steps_days: steps,
  targets_hit: Number(sleep >= 7) + Number(workout >= 3) + Number(steps >= 3),
  score: 50,
  streak,
})

async function publish(week, lines) {
  await q('insert into public.weekly_reports (week_start, payload) values ($1::date, $2::jsonb)', [
    week,
    JSON.stringify(lines),
  ])
}

describe('own_report_weeks', () => {
  beforeEach(async () => {
    await publish('2026-11-02', [line(alice, 'Alice', 7, 3, 3, 2), line(bob, 'Bob', 3, 1, 1, 0)])
    await publish('2026-11-09', [line(alice, 'Alice', 5, 4, 2, 0), line(bob, 'Bob', 7, 3, 3, 1)])
    await publish('2026-11-16', [line(bob, 'Bob', 7, 3, 3, 2)])
  })

  it("returns only the caller's own line from each report, newest week first", async () => {
    const rows = await rowsAs(
      db,
      alice,
      `select week_start::text as week, sleep_days, workout_days, steps_days, targets_hit, streak
       from public.own_report_weeks()`,
    )
    expect(rows).toEqual([
      {
        week: '2026-11-09',
        sleep_days: 5,
        workout_days: 4,
        steps_days: 2,
        targets_hit: 1,
        streak: 0,
      },
      {
        week: '2026-11-02',
        sleep_days: 7,
        workout_days: 3,
        steps_days: 3,
        targets_hit: 3,
        streak: 2,
      },
    ])
  })

  it("never returns another member's name, id or numbers", async () => {
    const result = await asUser(db, alice, 'select * from public.own_report_weeks()')
    expect(result.fields.map((field) => field.name)).toEqual([
      'week_start',
      'sleep_days',
      'workout_days',
      'steps_days',
      'targets_hit',
      'streak',
    ])
    expect(JSON.stringify(result.rows)).not.toMatch(/Bob|bob\.fake|@/)
  })

  it('respects the limit', async () => {
    const rows = await rowsAs(
      db,
      bob,
      'select week_start::text as week from public.own_report_weeks(2)',
    )
    expect(rows.map((row) => row.week)).toEqual(['2026-11-16', '2026-11-09'])
  })

  it('refuses a limit outside 1 to 104', async () => {
    await expect(asUser(db, alice, 'select * from public.own_report_weeks(0)')).rejects.toThrow(
      LIMIT,
    )
    await expect(asUser(db, alice, 'select * from public.own_report_weeks(105)')).rejects.toThrow(
      LIMIT,
    )
  })

  it('is for members: the Ghost and a non-member are refused, a visitor cannot call it', async () => {
    await expect(asUser(db, ghost, 'select * from public.own_report_weeks()')).rejects.toThrow(
      NOT_MEMBER,
    )
    await expect(asUser(db, dana, 'select * from public.own_report_weeks()')).rejects.toThrow(
      NOT_MEMBER,
    )
    await expect(asAnon(db, 'select * from public.own_report_weeks()')).rejects.toThrow(DENIED)
  })
})

describe('my_received_ratings', () => {
  async function showingOff(author, createdAt) {
    const { rows } = await q(
      `insert into public.posts (author_id, kind, showing_off_category, photo_path, created_at)
       values ($1, 'showing_off', 'hair', $2, $3) returning id`,
      [author, `${author}/${crypto.randomUUID()}.jpg`, createdAt],
    )
    return rows[0].id
  }
  const rate = (user, post, scores) =>
    asUser(db, user, 'select public.rate_post($1, $2, $3, $4)', [post, ...scores])

  it('returns one row per own post with the average of each category, newest first', async () => {
    const older = await showingOff(alice, '2026-12-01T10:00:00Z')
    const newer = await showingOff(alice, '2026-12-08T10:00:00Z')
    await rate(bob, older, [4, 3, 5])
    await rate(cara, older, [2, 3, 4])
    await rate(bob, newer, [5, 5, 5])
    const rows = await rowsAs(
      db,
      alice,
      `select post_id, rated_count, avg_face_skin::float as face, avg_hair::float as hair,
              avg_presentation::float as presentation
       from public.my_received_ratings()`,
    )
    expect(rows).toEqual([
      { post_id: newer, rated_count: 1, face: 5, hair: 5, presentation: 5 },
      { post_id: older, rated_count: 2, face: 3, hair: 3, presentation: 4.5 },
    ])
  })

  it('returns no rater, no name and no email', async () => {
    const post = await showingOff(alice, '2026-12-01T10:00:00Z')
    await rate(bob, post, [4, 4, 4])
    const result = await asUser(db, alice, 'select * from public.my_received_ratings()')
    expect(result.fields.map((field) => field.name)).toEqual([
      'post_id',
      'posted_at',
      'rated_count',
      'avg_face_skin',
      'avg_hair',
      'avg_presentation',
    ])
    expect(JSON.stringify(result.rows)).not.toMatch(/Bob|bob\.fake|@/)
  })

  it("never returns ratings of someone else's post", async () => {
    const bobs = await showingOff(bob, '2026-12-01T10:00:00Z')
    await rate(cara, bobs, [5, 5, 5])
    expect(await rowsAs(db, alice, 'select * from public.my_received_ratings()')).toEqual([])
    expect(await rowsAs(db, bob, 'select * from public.my_received_ratings()')).toHaveLength(1)
  })

  it('leaves out a post nobody has rated, and a former member’s rating', async () => {
    const post = await showingOff(alice, '2026-12-01T10:00:00Z')
    await showingOff(alice, '2026-12-02T10:00:00Z')
    await rate(bob, post, [4, 4, 4])
    await rate(cara, post, [2, 2, 2])
    await q('delete from public.memberships where user_id = $1', [cara])
    const rows = await rowsAs(
      db,
      alice,
      'select post_id, rated_count, avg_face_skin::float as face from public.my_received_ratings()',
    )
    expect(rows).toEqual([{ post_id: post, rated_count: 1, face: 4 }])
  })

  it('is for members: the Ghost and a non-member are refused, a visitor cannot call it', async () => {
    await expect(asUser(db, ghost, 'select * from public.my_received_ratings()')).rejects.toThrow(
      NOT_MEMBER,
    )
    await expect(asUser(db, dana, 'select * from public.my_received_ratings()')).rejects.toThrow(
      NOT_MEMBER,
    )
    await expect(asAnon(db, 'select * from public.my_received_ratings()')).rejects.toThrow(DENIED)
    await expect(asUser(db, alice, 'select * from public.my_received_ratings(0)')).rejects.toThrow(
      LIMIT,
    )
  })
})

describe('export_my_data', () => {
  const exportFor = async (user) =>
    (await asUser(db, user, 'select public.export_my_data() as data')).rows[0].data

  beforeEach(async () => {
    // Alice and Bob each have a check-in, a body entry, a post, a goal and a progress photo.
    for (const [user, sleep, weight] of [
      [alice, 7.5, 71.2],
      [bob, 6.5, 99.9],
    ]) {
      await q(
        `insert into public.daily_checkins (user_id, day, sleep_hours, workout, steps_k)
         values ($1, public.ist_today(), $2, true, null)`,
        [user, sleep],
      )
      await q(
        `insert into public.body_checkins (user_id, week_start, weight_kg, waist_cm, body_fat_pct)
         values ($1, public.week_start(public.ist_today()), $2, null, 18.5)`,
        [user, weight],
      )
      await q(
        `insert into public.posts (author_id, kind, update_category, body)
         values ($1, 'update', 'workout', $2)`,
        [user, `A note from ${user === alice ? 'Alice' : 'Bob'}`],
      )
      await q(
        `insert into public.progress_photos (user_id, week_start, path)
         values ($1, public.week_start(public.ist_today()), $2)`,
        [user, `${user}/${crypto.randomUUID()}.webp`],
      )
    }
    await q(
      `insert into public.member_goals (user_id, kind, target, ends_on)
       values ($1, 'weight_kg', 65, public.ist_today() + 20), ($2, 'workout_days', 5, public.ist_today() + 20)`,
      [bob, alice],
    )
  })

  it('contains the caller’s own posts, check-ins, body entries, goal and photo weeks', async () => {
    const data = await exportFor(alice)
    expect(Object.keys(data).sort()).toEqual([
      'body_checkins',
      'daily_checkins',
      'exported_at',
      'goal',
      'posts',
      'profile',
      'progress_photo_weeks',
      'ratings_received',
    ])
    expect(data.profile.display_name).toBe('Alice')
    expect(data.posts).toHaveLength(2) // the update and the check-in post the trigger made
    expect(data.posts.map((post) => post.body)).toContain('A note from Alice')
    expect(data.daily_checkins).toEqual([
      expect.objectContaining({ sleep_hours: 7.5, workout: true, steps_k: null }),
    ])
    expect(data.body_checkins).toEqual([
      expect.objectContaining({
        weight_kg: 71.2,
        waist_cm: null,
        body_fat_pct: 18.5,
        is_baseline: false,
      }),
    ])
    expect(data.goal).toMatchObject({ kind: 'workout_days', target: 5 })
    expect(data.progress_photo_weeks).toHaveLength(1)
  })

  it('contains nothing of anyone else’s: no check-in, body value, post, goal, photo, id or email', async () => {
    const text = JSON.stringify(await exportFor(alice))
    expect(text).not.toContain('99.9')
    expect(text).not.toContain('Bob')
    expect(text).not.toContain('A note from Bob')
    expect(text).not.toContain(bob)
    expect(text).not.toContain(cara)
    expect(text).not.toMatch(/@|example\.test|fake/)
    // Bob's weight goal is not hers.
    expect(JSON.parse(text).goal.kind).toBe('workout_days')
  })

  it('does not include the storage paths of photos or users ids', async () => {
    const text = JSON.stringify(await exportFor(alice))
    expect(text).not.toContain(alice)
    expect(text).not.toMatch(/\.webp|\.jpg/)
  })

  it('names a rater by display name only, and only current members', async () => {
    const { rows } = await q(
      `select id from public.posts where author_id = $1 and kind = 'update' limit 1`,
      [alice],
    )
    expect(rows).toHaveLength(1) // an Update post cannot be rated; the Showing Off one below can
    const showing = await q(
      `insert into public.posts (author_id, kind, showing_off_category, photo_path)
       values ($1, 'showing_off', 'hair', $2) returning id`,
      [alice, `${alice}/${crypto.randomUUID()}.jpg`],
    )
    await asUser(db, bob, 'select public.rate_post($1, 4, 3, 5)', [showing.rows[0].id])
    await asUser(db, cara, 'select public.rate_post($1, 1, 1, 1)', [showing.rows[0].id])
    await q('delete from public.memberships where user_id = $1', [cara])
    const data = await exportFor(alice)
    expect(data.ratings_received).toEqual([
      expect.objectContaining({ rater: 'Bob', face_skin: 4, hair: 3, presentation: 5 }),
    ])
    expect(JSON.stringify(data)).not.toMatch(/@|Cara/)
  })

  it('gives a member with no data an empty, well-formed export', async () => {
    const data = await exportFor(cara)
    expect(data.posts).toEqual([])
    expect(data.daily_checkins).toEqual([])
    expect(data.body_checkins).toEqual([])
    expect(data.ratings_received).toEqual([])
    expect(data.goal).toBeNull()
    expect(data.progress_photo_weeks).toEqual([])
  })

  it('is for members: the Ghost and a non-member are refused, a visitor cannot call it', async () => {
    await expect(exportFor(ghost)).rejects.toThrow(/only a member/)
    await expect(exportFor(dana)).rejects.toThrow(/only a member/)
    await expect(asAnon(db, 'select public.export_my_data()')).rejects.toThrow(DENIED)
  })
})
