// @vitest-environment node
// Tests for the weekly report migration (20261215170000_weekly_report.sql), run against PGlite with
// the same harness as rls.test.mjs. No Docker and no network. Fake names and fake numbers only.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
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
const NOT_MEMBER = /only members and admins/
const NOT_YET = /not over yet/
const NOT_MONDAY = /must start on a Monday/

// Weeks are Monday to Sunday in IST. These weeks are all long over, so publishing them is allowed.
const WEEK = '2026-11-02'
const LAST_WEEK = '2026-10-26'
const TWO_WEEKS_AGO = '2026-10-19'
const THREE_WEEKS_AGO = '2026-10-12'

/** The date `n` days after WEEK (IST days, plain calendar arithmetic). */
function dayOf(n, from = WEEK) {
  return new Date(Date.parse(`${from}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
}

let db
let alice // member: the sample week's full marks
let bob // member: sleep 6.9 every day, workout and steps on three days, a post outside the week
let cara // member: sleep 7 on four days, workout on five, no steps
let dana // signed in, not a member
let ghost // the admin

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

const q = (sql, params) => db.query(sql, params)

async function checkin(user, day, { sleep = null, workout = null, steps = null }) {
  await q(
    'insert into public.daily_checkins (user_id, day, sleep_hours, workout, steps_k) values ($1, $2, $3, $4, $5)',
    [user, day, sleep, workout, steps],
  )
}

async function post(user, { category, createdAt }) {
  await q(
    `insert into public.posts (author_id, kind, update_category, body, created_at)
     values ($1, 'update', $2, 'Logged', $3)`,
    [user, category, createdAt],
  )
}

/** Seven days of check-ins for WEEK, with `sleep` on every day. */
async function sevenDaysOfSleep(user, sleep) {
  for (let i = 0; i < 7; i += 1) await checkin(user, dayOf(i), { sleep })
}

/** A week in which the workout and steps targets are hit (or not), for the streak tests. */
async function seedWeek(user, weekStart, { workout = 0, steps = 0, sleep = null }) {
  for (let i = 0; i < 7; i += 1) {
    await checkin(user, dayOf(i, weekStart), {
      sleep,
      workout: i < workout ? true : null,
      steps: i < steps ? 8 : null,
    })
  }
}

async function publish(week) {
  return (await q('select public.publish_weekly_report($1::date) as stored', [week])).rows[0].stored
}

async function snapshot(week) {
  return (await q('select payload from public.weekly_reports where week_start = $1::date', [week]))
    .rows[0].payload
}

/**
 * The week's live counts as a map from display name to row. Read from the internal calculation
 * (weekly_metrics_for) as the owner, since no client can call it; the snapshot is the client view.
 */
async function metricsByName(week) {
  const { rows } = await q(
    'select display_name, sleep_days, workout_days, steps_days, targets_hit, score from public.weekly_metrics_for($1::date)',
    [week],
  )
  return Object.fromEntries(rows.map((row) => [row.display_name, row]))
}

/** The streak stored for a member in the published snapshot of a week. */
async function storedStreak(week, userId) {
  return (await snapshot(week)).find((member) => member.user_id === userId).streak
}

/** The live streak for a member, as the calculation sees it now. */
async function liveStreak(user, week) {
  return (await q('select public.streak_for($1::uuid, $2::date) as s', [user, week])).rows[0].s
}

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

  // Alice: sleep 7 every day. Workout yes on Mon and Tue (Tue also has a workout post, which must
  // count once), and a workout post on Wed. Steps 8, 8.5 and 12 on Mon to Wed; 7.99 on Thu is a miss.
  await sevenDaysOfSleep(alice, 7)
  await q(
    'update public.daily_checkins set workout = true where user_id = $1 and day in ($2, $3)',
    [alice, dayOf(0), dayOf(1)],
  )
  for (const [offset, steps] of [
    [0, 8],
    [1, 8.5],
    [2, 12],
    [3, 7.99],
  ]) {
    await q('update public.daily_checkins set steps_k = $3 where user_id = $1 and day = $2', [
      alice,
      dayOf(offset),
      steps,
    ])
  }
  await post(alice, { category: 'workout', createdAt: `${dayOf(1)}T06:00:00+05:30` })
  await post(alice, { category: 'workout', createdAt: `${dayOf(2)}T06:00:00+05:30` })
  await post(alice, { category: 'general', createdAt: `${dayOf(5)}T06:00:00+05:30` })

  // Bob: sleep 6.9 every day (a miss). Workout yes on Mon and Tue, a workout post on Wed, and a
  // workout post on the next Monday IST (outside the week, so it does not count). Steps on Mon to
  // Wed only; the rest are blank.
  for (let i = 0; i < 7; i += 1) await checkin(bob, dayOf(i), { sleep: 6.9 })
  await q(
    'update public.daily_checkins set workout = true where user_id = $1 and day in ($2, $3)',
    [bob, dayOf(0), dayOf(1)],
  )
  await q(
    'update public.daily_checkins set steps_k = 8 where user_id = $1 and day in ($2, $3, $4)',
    [bob, dayOf(0), dayOf(1), dayOf(2)],
  )
  await post(bob, { category: 'workout', createdAt: `${dayOf(2)}T06:00:00+05:30` })
  // 00:30 IST on the Monday after the week: outside it.
  await post(bob, { category: 'workout', createdAt: `${dayOf(7)}T00:30:00+05:30` })

  // Cara: sleep 7 on Mon to Thu, the rest blank. Workout yes on five days. No steps at all.
  for (let i = 0; i < 4; i += 1) await checkin(cara, dayOf(i), { sleep: 7 })
  for (let i = 4; i < 7; i += 1) await checkin(cara, dayOf(i), { sleep: null })
  await q('update public.daily_checkins set workout = true where user_id = $1 and day <= $2', [
    cara,
    dayOf(4),
  ])

  // Dana is not a member, so nothing she logs appears in the report.
  await sevenDaysOfSleep(dana, 8)
})

describe('who can read the weekly report', () => {
  it('lets members and the admin read the stored report and the metrics', async () => {
    expect(await publish(WEEK)).toBe(true)
    for (const user of [alice, bob, cara, ghost]) {
      expect(
        await rowsAs(db, user, 'select week_start::text as week from public.weekly_reports'),
      ).toEqual([{ week: WEEK }])
    }
  })

  it('hides the report from a signed-in non-member and refuses the body changes', async () => {
    await publish(WEEK)
    expect(await rowsAs(db, dana, 'select * from public.weekly_reports')).toEqual([])
    await expect(
      asUser(db, dana, 'select * from public.weekly_report_body($1::date)', [WEEK]),
    ).rejects.toThrow(NOT_MEMBER)
  })

  it('gives visitors without a session nothing', async () => {
    await publish(WEEK)
    await expect(asAnon(db, 'select * from public.weekly_reports')).rejects.toThrow(DENIED)
    await expect(
      asAnon(db, 'select * from public.weekly_report_body($1::date)', [WEEK]),
    ).rejects.toThrow(DENIED)
  })

  it('refuses a week that does not start on a Monday', async () => {
    await expect(
      asUser(db, alice, 'select * from public.weekly_report_body($1::date)', ['2026-11-03']),
    ).rejects.toThrow(NOT_MONDAY)
  })
})

describe('day counts', () => {
  it('counts sleep at 7 hours or more, so 7 counts and 6.9 does not', async () => {
    const metrics = await metricsByName(WEEK)
    expect(metrics.Alice.sleep_days).toBe(7)
    expect(metrics.Bob.sleep_days).toBe(0)
    expect(metrics.Cara.sleep_days).toBe(4)
  })

  it('counts a workout day once, whether it has a yes, a workout post, or both', async () => {
    const metrics = await metricsByName(WEEK)
    // Alice: Mon yes, Tue yes and a post (once), Wed post only. Thu has a general post, which is not a workout.
    expect(metrics.Alice.workout_days).toBe(3)
    // Bob: Mon and Tue yes, Wed post. The post the next Monday is outside the week.
    expect(metrics.Bob.workout_days).toBe(3)
    expect(metrics.Cara.workout_days).toBe(5)
  })

  it('counts steps at 8 thousand or more: 8 counts, 7.99 and a blank do not', async () => {
    const metrics = await metricsByName(WEEK)
    expect(metrics.Alice.steps_days).toBe(3) // 8, 8.5 and 12; the 7.99 day is a miss
    expect(metrics.Bob.steps_days).toBe(3) // 8 on three days; blanks are misses
    expect(metrics.Cara.steps_days).toBe(0)
  })

  it('never counts Dana, who is not a member', async () => {
    const metrics = await metricsByName(WEEK)
    expect(Object.keys(metrics).sort()).toEqual(['Alice', 'Bob', 'Cara'])
  })
})

describe('targets hit and score', () => {
  it('gives exact targets and scores for the sample week', async () => {
    const metrics = await metricsByName(WEEK)
    expect(metrics.Alice).toMatchObject({ targets_hit: 3 })
    expect(Number(metrics.Alice.score)).toBe(100)
    // Bob: no sleep target; workout and steps met. Score (0 + 1 + 1) / 3 = 66.67, shown as 67.
    expect(metrics.Bob).toMatchObject({ targets_hit: 2 })
    expect(Number(metrics.Bob.score)).toBe(67)
    // Cara: sleep 4 of 7 (a miss), workout met, no steps. Score (4/7 + 1 + 0) / 3 = 52.38, shown as 52.
    expect(metrics.Cara).toMatchObject({ targets_hit: 1 })
    expect(Number(metrics.Cara.score)).toBe(52)
  })

  it('counts the sleep target only when all seven days are sleep of 7 or more', async () => {
    await q('update public.daily_checkins set sleep_hours = 6.9 where user_id = $1 and day = $2', [
      alice,
      dayOf(6),
    ])
    const metrics = await metricsByName(WEEK)
    expect(metrics.Alice).toMatchObject({ sleep_days: 6, targets_hit: 2 })
    expect(Number(metrics.Alice.score)).toBe(95) // (6/7 + 1 + 1) / 3 = 95.24
  })
})

describe('streak', () => {
  it('counts consecutive qualifying weeks back from the week, and stops at a break', async () => {
    const eli = await createUser(db, { name: 'Eli', email: 'eli.fake@example.test' })
    await makeMember(db, eli)
    await seedWeek(eli, THREE_WEEKS_AGO, { workout: 0, steps: 3 }) // workout missed: a break
    await seedWeek(eli, TWO_WEEKS_AGO, { workout: 3, steps: 3 })
    await seedWeek(eli, LAST_WEEK, { workout: 3, steps: 3 })
    await seedWeek(eli, WEEK, { workout: 3, steps: 3 })
    const streak = async (week) =>
      (await q('select public.streak_for($1::uuid, $2::date) as s', [eli, week])).rows[0].s
    expect(await streak(WEEK)).toBe(3)
    expect(await streak(TWO_WEEKS_AGO)).toBe(1)
    expect(await streak(THREE_WEEKS_AGO)).toBe(0)

    const fay = await createUser(db, { name: 'Fay', email: 'fay.fake@example.test' })
    await makeMember(db, fay)
    await seedWeek(fay, TWO_WEEKS_AGO, { workout: 3, steps: 3 })
    await seedWeek(fay, LAST_WEEK, { workout: 3, steps: 2 }) // steps short: a break
    await seedWeek(fay, WEEK, { workout: 3, steps: 3 })
    expect(
      (await q('select public.streak_for($1::uuid, $2::date) as s', [fay, WEEK])).rows[0].s,
    ).toBe(1)
  })

  it('does not count sleep, so a week of sleep alone breaks the streak', async () => {
    const gus = await createUser(db, { name: 'Gus', email: 'gus.fake@example.test' })
    await makeMember(db, gus)
    await seedWeek(gus, WEEK, { workout: 0, steps: 3, sleep: 7 })
    expect(
      (await q('select public.streak_for($1::uuid, $2::date) as s', [gus, WEEK])).rows[0].s,
    ).toBe(0)
  })

  it('reports the streak in the published snapshot, and the leaderboard can use it', async () => {
    const eli = await createUser(db, { name: 'Eli', email: 'eli.fake@example.test' })
    await makeMember(db, eli)
    await seedWeek(eli, TWO_WEEKS_AGO, { workout: 3, steps: 3 })
    await seedWeek(eli, LAST_WEEK, { workout: 3, steps: 3 })
    await seedWeek(eli, WEEK, { workout: 3, steps: 3 })
    await publish(WEEK)
    const row = (await snapshot(WEEK)).find((member) => member.display_name === 'Eli')
    expect(row.streak).toBe(3)
    expect(row.targets_hit).toBe(2) // no sleep target; workout and steps met
  })

  it('returns 0 for someone with no data', async () => {
    const hal = await createUser(db, { name: 'Hal', email: 'hal.fake@example.test' })
    expect(
      (await q('select public.streak_for($1::uuid, $2::date) as s', [hal, WEEK])).rows[0].s,
    ).toBe(0)
  })

  it('stops looking back after 104 weeks, so a longer run reads as 104', async () => {
    // One user with 104 weeks of qualifying data, in a single statement. Week n is WEEK minus n weeks.
    const run = async (name, breakAt) => {
      const user = await createUser(db, { name, email: `${name}.fake@example.test` })
      await makeMember(db, user)
      await q(
        `insert into public.daily_checkins (user_id, day, workout, steps_k)
         select $1::uuid, $2::date - 7 * w.n + d.i, (d.i < 3 and w.n <> $3), 8
         from generate_series(0, 103) as w(n) cross join generate_series(0, 6) as d(i)`,
        [user, WEEK, breakAt],
      )
      return user
    }
    const unbroken = await run('Ivy', -1)
    const broken = await run('Jo', 50)
    const streak = async (user) =>
      (await q('select public.streak_for($1::uuid, $2::date) as s', [user, WEEK])).rows[0].s
    expect(await streak(unbroken)).toBe(104)
    expect(await streak(broken)).toBe(50)
  })
})

describe('publishing', () => {
  it('stores the snapshot once; the second call does nothing and keeps the first', async () => {
    expect(await publish(WEEK)).toBe(true)
    const first = await snapshot(WEEK)
    expect(first).toHaveLength(3)

    await q('update public.daily_checkins set steps_k = 0 where user_id = $1', [alice])
    expect(await publish(WEEK)).toBe(false)
    expect(await snapshot(WEEK)).toEqual(first)
    const { rows } = await q('select count(*)::int as n from public.weekly_reports')
    expect(rows[0].n).toBe(1)
  })

  it('stores each member with the day counts, targets, score and streak', async () => {
    await publish(WEEK)
    const alicesRow = (await snapshot(WEEK)).find((member) => member.display_name === 'Alice')
    expect(alicesRow).toEqual({
      user_id: alice,
      display_name: 'Alice',
      sleep_days: 7,
      workout_days: 3,
      steps_days: 3,
      targets_hit: 3,
      score: 100,
      streak: 1, // this week qualifies; the week before has no data, so the streak is 1
    })
  })

  it('keeps the stored snapshot and streak when data changes after publish', async () => {
    // Alice qualifies this week (3 workout days, 3 steps days) with no earlier snapshot: streak 1.
    expect(await publish(WEEK)).toBe(true)
    const first = await snapshot(WEEK)
    expect(await storedStreak(WEEK, alice)).toBe(1)
    expect(await liveStreak(alice, WEEK)).toBe(1)

    // Delete her Wednesday workout post and move her Monday steps to 0. Live, she now misses.
    await q(
      `delete from public.posts where author_id = $1 and update_category = 'workout' and created_at = $2::timestamptz`,
      [alice, `${dayOf(2)}T06:00:00+05:30`],
    )
    await q('update public.daily_checkins set steps_k = 0 where user_id = $1 and day = $2', [
      alice,
      dayOf(0),
    ])
    expect(await liveStreak(alice, WEEK)).toBe(0)

    // Publishing again stores nothing, and the snapshot and the streak the app reads do not change.
    expect(await publish(WEEK)).toBe(false)
    expect(await snapshot(WEEK)).toEqual(first)
    expect(await storedStreak(WEEK, alice)).toBe(1)
    const latest = await rowsAs(
      db,
      alice,
      `select (e.value ->> 'streak')::integer as streak
       from public.weekly_reports r cross join lateral jsonb_array_elements(r.payload) as e(value)
       where e.value ->> 'user_id' = $1::text
       order by r.week_start desc limit 1`,
      [alice],
    )
    expect(latest).toEqual([{ streak: 1 }])
  })

  it('chains a streak of three qualifying weeks through the snapshots, and a missed week resets it to 0', async () => {
    const eve = await createUser(db, { name: 'Eve', email: 'eve.fake@example.test' })
    await makeMember(db, eve)
    await seedWeek(eve, THREE_WEEKS_AGO, { workout: 3, steps: 3 })
    await seedWeek(eve, TWO_WEEKS_AGO, { workout: 3, steps: 3 })
    await seedWeek(eve, LAST_WEEK, { workout: 3, steps: 3 })
    await seedWeek(eve, WEEK, { workout: 2, steps: 3 }) // workout short: a miss

    expect(await publish(THREE_WEEKS_AGO)).toBe(true)
    expect(await publish(TWO_WEEKS_AGO)).toBe(true)
    expect(await storedStreak(THREE_WEEKS_AGO, eve)).toBe(1)
    expect(await storedStreak(TWO_WEEKS_AGO, eve)).toBe(2)

    // Remove the first week's data after it was published. The chain uses the stored streak, so the
    // third week still reads 3, while the live calculation now sees only two weeks.
    await q(
      'delete from public.daily_checkins where user_id = $1 and day >= $2::date and day < $2::date + 7',
      [eve, THREE_WEEKS_AGO],
    )
    expect(await publish(LAST_WEEK)).toBe(true)
    expect(await storedStreak(LAST_WEEK, eve)).toBe(3)
    expect(await liveStreak(eve, LAST_WEEK)).toBe(2)

    // This week misses the workout target, so the stored streak is 0.
    expect(await publish(WEEK)).toBe(true)
    expect(await storedStreak(WEEK, eve)).toBe(0)
  })

  it('skips a week that was never published: the next report chains from the last one that was', async () => {
    const fay = await createUser(db, { name: 'Fay', email: 'fay.fake@example.test' })
    await makeMember(db, fay)
    await seedWeek(fay, THREE_WEEKS_AGO, { workout: 3, steps: 3 })
    await seedWeek(fay, LAST_WEEK, { workout: 3, steps: 3 })
    // TWO_WEEKS_AGO has no data and is never published: it is skipped, not a miss.
    expect(await publish(THREE_WEEKS_AGO)).toBe(true)
    expect(await publish(LAST_WEEK)).toBe(true)
    expect(await storedStreak(THREE_WEEKS_AGO, fay)).toBe(1)
    expect(await storedStreak(LAST_WEEK, fay)).toBe(2)
  })

  it('starts a streak at 1 for the first qualifying week after a gap with no earlier snapshot', async () => {
    const gus = await createUser(db, { name: 'Gus', email: 'gus.fake@example.test' })
    await makeMember(db, gus)
    await seedWeek(gus, LAST_WEEK, { workout: 3, steps: 3 })
    // No snapshot exists before LAST_WEEK for Gus, so the streak falls back to the live count.
    expect(await publish(LAST_WEEK)).toBe(true)
    expect(await storedStreak(LAST_WEEK, gus)).toBe(1)
  })

  it('refuses to publish a week that is not over yet, so nothing is ever early', async () => {
    const notOver = (await q('select public.week_start(public.ist_today() + 7)::text as w')).rows[0]
      .w
    await expect(publish(notOver)).rejects.toThrow(NOT_YET)
    const { rows } = await q('select count(*)::int as n from public.weekly_reports')
    expect(rows[0].n).toBe(0)
  })

  it('refuses a week that does not start on a Monday', async () => {
    await expect(publish('2026-11-03')).rejects.toThrow(NOT_MONDAY)
  })

  it('keeps emails out of the snapshot', async () => {
    await publish(WEEK)
    expect(JSON.stringify(await snapshot(WEEK))).not.toMatch(/@|\.fake|example\.test/)
  })
})

describe('clients cannot publish or write the reports', () => {
  it('refuses publish to signed-in users and visitors', async () => {
    await expect(
      asUser(db, alice, 'select public.publish_weekly_report($1::date)', [WEEK]),
    ).rejects.toThrow(DENIED)
    await expect(
      asAnon(db, 'select public.publish_weekly_report($1::date)', [WEEK]),
    ).rejects.toThrow(DENIED)
  })

  it('refuses every write to weekly_reports, even by the admin', async () => {
    await publish(WEEK)
    for (const user of [alice, ghost]) {
      await expect(
        asUser(
          db,
          user,
          `insert into public.weekly_reports (week_start, payload) values ('2026-11-09', '[]')`,
        ),
      ).rejects.toThrow(DENIED)
      await expect(
        asUser(db, user, `update public.weekly_reports set payload = '[]'`),
      ).rejects.toThrow(DENIED)
      await expect(asUser(db, user, 'delete from public.weekly_reports')).rejects.toThrow(DENIED)
    }
    await expect(
      asAnon(
        db,
        `insert into public.weekly_reports (week_start, payload) values ('2026-11-09', '[]')`,
      ),
    ).rejects.toThrow(DENIED)
  })

  it('gives the reports table RLS, a read policy and no write policy', async () => {
    const { rows } = await q(`
      select c.relrowsecurity as rls,
        (select array_agg(p.polcmd::text order by p.polcmd::text) from pg_policy p where p.polrelid = c.oid) as cmds
      from pg_class c where c.oid = 'public.weekly_reports'::regclass`)
    expect(rows).toEqual([{ rls: true, cmds: ['r'] }])
  })
})

describe('body metrics', () => {
  // Alice: a join baseline, last week's entry (no fat reading), and this week's entry (no waist).
  // Bob: no join baseline, an entry three weeks ago, and this week's entry, so last week is missing.
  // Cara: a first week with only a join baseline and this week's entry.
  async function body(user, week, { weight = null, waist = null, fat = null, join = false }) {
    await q(
      `insert into public.body_checkins (user_id, week_start, is_join, weight_kg, waist_cm, body_fat_pct)
       values ($1, $2::date, $3, $4, $5, $6)`,
      [user, join ? WEEK : week, join, weight, waist, fat],
    )
  }

  beforeEach(async () => {
    await body(alice, WEEK, { weight: 80, waist: 90, fat: 20, join: true })
    await body(alice, LAST_WEEK, { weight: 79.5, waist: 89 })
    await body(alice, WEEK, { weight: 79, fat: 19.5 })
    await body(bob, THREE_WEEKS_AGO, { weight: 82 })
    await body(bob, WEEK, { weight: 81 })
    await body(cara, WEEK, { weight: 85, waist: 95, fat: 25, join: true })
    await body(cara, WEEK, { weight: 84, waist: 94 })
  })

  // PGlite hands numeric columns back as strings ("79.00"); PostgREST sends them as JSON numbers.
  const number = (value) => (value === null ? null : Number(value))
  // Each person can read only their own body row, so this asks for each of them as themselves.
  const bodyRowsFor = (as) =>
    rowsAs(
      db,
      as,
      'select display_name, weight_kg, waist_cm, body_fat_pct, prev_weight_kg, prev_waist_cm, prev_body_fat_pct, weight_change_kg, waist_change_cm, body_fat_change_pct, weight_overall_change_kg, waist_overall_change_cm, body_fat_overall_change_pct from public.weekly_report_body($1::date)',
      [WEEK],
    )
  const bodyRows = async () =>
    Object.fromEntries(
      (await Promise.all([alice, bob, cara].map((user) => bodyRowsFor(user))))
        .flat()
        .map((row) => [
          row.display_name,
          Object.fromEntries(
            Object.entries(row).map(([key, value]) => [
              key,
              key === 'display_name' ? value : number(value),
            ]),
          ),
        ]),
    )

  it('gives the weekly change against last Monday and the overall change against the join baseline', async () => {
    const rows = await bodyRows()
    expect(rows.Alice).toMatchObject({
      weight_kg: 79,
      waist_cm: null,
      body_fat_pct: 19.5,
      prev_weight_kg: 79.5,
      prev_waist_cm: 89,
      prev_body_fat_pct: null,
      weight_change_kg: -0.5,
      waist_change_cm: null,
      body_fat_change_pct: null,
      weight_overall_change_kg: -1,
      waist_overall_change_cm: null,
      body_fat_overall_change_pct: -0.5,
    })
  })

  it('measures the first week against the join baseline', async () => {
    const rows = await bodyRows()
    expect(rows.Cara).toMatchObject({
      weight_kg: 84,
      waist_cm: 94,
      body_fat_pct: null,
      prev_weight_kg: 85,
      prev_waist_cm: 95,
      prev_body_fat_pct: 25,
      weight_change_kg: -1,
      waist_change_cm: -1,
      body_fat_change_pct: null,
      weight_overall_change_kg: -1,
      waist_overall_change_cm: -1,
      body_fat_overall_change_pct: null,
    })
  })

  it('shows nulls, never a miss or a zero, for missing values and a skipped week', async () => {
    const rows = await bodyRows()
    // Bob has no join baseline and skipped last week: no weekly or overall change can be given.
    expect(rows.Bob).toMatchObject({
      weight_kg: 81,
      prev_weight_kg: null,
      weight_change_kg: null,
      weight_overall_change_kg: null,
      waist_change_cm: null,
      body_fat_change_pct: null,
    })
  })

  it('is open to members and the admin only, and keeps body data out of the snapshot', async () => {
    await expect(
      asUser(db, dana, 'select * from public.weekly_report_body($1::date)', [WEEK]),
    ).rejects.toThrow(NOT_MEMBER)
    await publish(WEEK)
    expect(JSON.stringify(await snapshot(WEEK))).not.toMatch(/weight|waist|body_fat/)
  })

  it('gives each person only their own body row, and the Ghost none', async () => {
    for (const [user, name] of [
      [alice, 'Alice'],
      [bob, 'Bob'],
      [cara, 'Cara'],
    ]) {
      const rows = await bodyRowsFor(user)
      expect(rows.map((row) => row.display_name)).toEqual([name])
    }
    expect(await bodyRowsFor(ghost)).toEqual([])
    expect(Object.keys(await bodyRows()).sort()).toEqual(['Alice', 'Bob', 'Cara'])
  })
})

describe('privileges and the scheduled publish', () => {
  it('grants clients only the one read function, and no internal function to anyone', async () => {
    const { rows } = await q(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('weekly_metrics_for', 'streak_for', 'current_report_week', 'weekly_body_for',
          'weekly_report_body', 'publish_weekly_report')
        and (
          exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
            where a.grantee = 0 and a.privilege_type = 'EXECUTE')
          or has_function_privilege('anon', p.oid, 'execute')
          or has_function_privilege('service_role', p.oid, 'execute')
        )`)
    expect(rows).toEqual([])
    const authenticated = await q(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname in ('weekly_report_body', 'publish_weekly_report', 'streak_for')
        and has_function_privilege('authenticated', p.oid, 'execute')
      order by p.proname`)
    expect(authenticated.rows.map((row) => row.proname)).toEqual(['weekly_report_body'])
  })

  it('skips the pg_cron block where pg_cron is not installed', async () => {
    const { rows } = await q(`
      select (select count(*)::int from pg_namespace where nspname = 'cron') as cron_schema,
             (select count(*)::int from pg_available_extensions where name = 'pg_cron') as available`)
    expect(rows).toEqual([{ cron_schema: 0, available: 0 }])
    const sql = readFileSync(
      join(import.meta.dirname, '..', 'migrations', '20261215170000_weekly_report.sql'),
      'utf8',
    )
    expect(sql).toMatch(
      /if exists \(select 1 from pg_available_extensions where name = 'pg_cron'\)/,
    )
    expect(sql).toMatch(/'30 17 \* \* 0'/)
    expect(sql).toMatch(/'select public\.publish_weekly_report\(public\.current_report_week\(\)\)'/)
  })

  it('works out the current report week from IST, whatever the session time zone', async () => {
    for (const zone of ['UTC', 'America/Los_Angeles']) {
      await q(`set time zone '${zone}'`)
      const { rows } = await q(`
        select public.current_report_week()::text as w,
               public.week_start((now() at time zone 'Asia/Kolkata')::date)::text as expected`)
      expect(rows[0].w).toBe(rows[0].expected)
    }
    await q('reset time zone')
  })
})
