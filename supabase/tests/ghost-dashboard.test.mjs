// @vitest-environment node
// Tests for the Ghost's dashboard and admin action log (20261226010200_ghost_dashboard.sql), run
// against PGlite with the same harness as rls.test.mjs. No Docker and no network. All names and
// addresses are fake.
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
const ONLY_ADMIN = /only an admin/

let db
let alice // member, checks in and posts
let bob // member, quiet, notifications off
let dana // waiting
let ghost // admin

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  await db.query('delete from public.admin_actions')
  await db.query('delete from public.weekly_reports')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeAdmin(db, ghost)
})

const log = async () =>
  (
    await db.query(
      `select a.action, a.target, p.display_name as actor
       from public.admin_actions a left join public.profiles p on p.id = a.actor_id
       order by a.created_at, a.id`,
    )
  ).rows

/** A check-in for `user` on the IST day `daysAgo` days back (the owner writes it, so the day is free). */
const checkin = (user, daysAgo) =>
  db.query(
    'insert into public.daily_checkins (user_id, day) values ($1, public.ist_today() - $2::integer)',
    [user, daysAgo],
  )

describe('the member overview', () => {
  it('gives the Ghost one row per member with dates, a 14-day count and two flags', async () => {
    await checkin(alice, 0)
    await checkin(alice, 3)
    await checkin(alice, 13)
    await checkin(alice, 14) // outside the 14 days
    await asUser(
      db,
      alice,
      `insert into public.posts (author_id, kind, update_category, body)
       values ($1, 'update', 'general', 'hello')`,
      [alice],
    )
    await db.query(
      'insert into public.notification_preferences (user_id, activity, nudges) values ($1, false, false)',
      [bob],
    )
    await db.query(
      `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
       values ($1, 'https://fcm.googleapis.com/fcm/send/fake-token', 'k', 'a')`,
      [alice],
    )

    const rows = await rowsAs(db, ghost, 'select * from public.ghost_member_overview()')
    expect(rows.map((row) => row.display_name)).toEqual(['Alice', 'Bob'])
    const [a, b] = rows
    expect(a.checkin_days_14).toBe(3)
    expect(a.last_post_at).toBeInstanceOf(Date)
    expect(a.last_checkin_day).toBeTruthy()
    expect(a.notifications_on).toBe(true)
    expect(a.push_enabled).toBe(true)
    expect(b).toMatchObject({
      checkin_days_14: 0,
      last_post_at: null,
      last_checkin_day: null,
      notifications_on: false,
      push_enabled: false,
    })
  })

  it('leaves out the automatic check-in posts when it dates the last post', async () => {
    await checkin(alice, 0)
    const [row] = await rowsAs(db, ghost, 'select * from public.ghost_member_overview()')
    expect(row.last_post_at).toBeNull()
  })

  it('counts notifications as on when only one preference is on, or there is no row', async () => {
    await db.query(
      'insert into public.notification_preferences (user_id, activity, nudges) values ($1, false, true)',
      [alice],
    )
    const rows = await rowsAs(
      db,
      ghost,
      'select display_name, notifications_on from public.ghost_member_overview()',
    )
    expect(rows).toEqual([
      { display_name: 'Alice', notifications_on: true },
      { display_name: 'Bob', notifications_on: true },
    ])
  })

  it('exposes counts, dates and flags only: no body data, endpoint or email', async () => {
    const rows = await rowsAs(db, ghost, 'select * from public.ghost_member_overview()')
    expect(Object.keys(rows[0]).sort()).toEqual([
      'checkin_days_14',
      'display_name',
      'last_checkin_day',
      'last_post_at',
      'notifications_on',
      'push_enabled',
      'user_id',
    ])
  })

  it('is for the Ghost alone', async () => {
    for (const user of [alice, dana]) {
      await expect(
        asUser(db, user, 'select * from public.ghost_member_overview()'),
      ).rejects.toThrow(ONLY_ADMIN)
    }
    await expect(asAnon(db, 'select * from public.ghost_member_overview()')).rejects.toThrow(DENIED)
  })
})

describe('the admin action log', () => {
  it('records an admission, a removal and a post deleted by the Ghost', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    await asUser(db, ghost, 'select public.admin_remove_member($1)', [bob])
    const post = (
      await asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, update_category, body)
         values ($1, 'update', 'general', 'hello') returning id`,
        [alice],
      )
    ).rows[0].id
    await asUser(db, ghost, 'delete from public.posts where id = $1', [post])
    expect(await log()).toEqual([
      { action: 'admit', target: 'Dana', actor: 'Ghost' },
      { action: 'remove', target: 'Bob', actor: 'Ghost' },
      { action: 'delete_post', target: 'post by Alice', actor: 'Ghost' },
    ])
  })

  it('does not record a repeat admission, a removal of a non-member or a refused call', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    await asUser(db, ghost, 'select public.admin_remove_member(gen_random_uuid())')
    await expect(asUser(db, alice, 'select public.admin_remove_member($1)', [bob])).rejects.toThrow(
      ONLY_ADMIN,
    )
    expect(await log()).toEqual([{ action: 'admit', target: 'Dana', actor: 'Ghost' }])
  })

  it('does not record a member deleting their own post, or the nightly purge', async () => {
    const post = (
      await asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, update_category, body)
         values ($1, 'update', 'general', 'hello') returning id`,
        [alice],
      )
    ).rows[0].id
    await asUser(db, alice, 'delete from public.posts where id = $1', [post])
    await db.query(`select public.purge_expired_history(public.ist_today() + 400)`)
    expect(await log()).toEqual([])
  })

  it('keeps a line readable after the member it names is gone', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    await db.query('delete from auth.users where id = $1', [dana])
    expect(await log()).toEqual([{ action: 'admit', target: 'Dana', actor: 'Ghost' }])
  })

  it('is readable by the Ghost alone', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    expect(await rowsAs(db, ghost, 'select action from public.admin_actions')).toHaveLength(1)
    expect(await rowsAs(db, alice, 'select action from public.admin_actions')).toEqual([])
    expect(await rowsAs(db, dana, 'select action from public.admin_actions')).toEqual([])
    await expect(asAnon(db, 'select * from public.admin_actions')).rejects.toThrow(DENIED)
  })

  it('cannot be written, changed or cleared by any client, the Ghost included', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    for (const sql of [
      `insert into public.admin_actions (action, target) values ('admit', 'x')`,
      `update public.admin_actions set target = 'x'`,
      'delete from public.admin_actions',
    ]) {
      await expect(asUser(db, ghost, sql)).rejects.toThrow(DENIED)
    }
    await expect(asUser(db, ghost, `select public.log_admin_action('admit', 'x')`)).rejects.toThrow(
      DENIED,
    )
  })

  it('survives the Ghost account being deleted, with no actor', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    await db.query('delete from auth.users where id = $1', [ghost])
    expect(await log()).toEqual([{ action: 'admit', target: 'Dana', actor: null }])
  })
})

describe('missed weekly reports', () => {
  const monday = async (weeksAgo) =>
    (
      await db.query(`select (public.current_report_week() - 7 * $1::integer)::text as week`, [
        weeksAgo,
      ])
    ).rows[0].week
  const missed = async () =>
    (await rowsAs(db, ghost, 'select week from public.ghost_missed_report_weeks() as week')).map(
      (row) => row.week,
    )

  it('lists finished weeks since the first check-in that have no report, newest first', async () => {
    await checkin(alice, 20) // three weeks back or so
    const rows = await rowsAs(
      db,
      ghost,
      'select w::text as week from public.ghost_missed_report_weeks() as w',
    )
    const weeks = rows.map((row) => row.week)
    expect(weeks.length).toBeGreaterThanOrEqual(2)
    expect(weeks[0]).toBe(await monday(1))
    expect([...weeks].sort().reverse()).toEqual(weeks)
    expect(weeks).not.toContain(await monday(0)) // the current week is not over
  })

  it('lists nothing when nobody has ever checked in', async () => {
    expect(await missed()).toEqual([])
  })

  it('publishes a finished week once, logs it, and does nothing the second time', async () => {
    await checkin(alice, 20)
    const week = await monday(2)
    const publish = async () =>
      (
        await rowsAs(db, ghost, 'select public.admin_publish_missed_report($1::date) as stored', [
          week,
        ])
      )[0].stored
    expect(await publish()).toBe(true)
    expect(await publish()).toBe(false)
    expect(
      (await db.query('select 1 from public.weekly_reports where week_start = $1', [week])).rows,
    ).toHaveLength(1)
    expect(await log()).toEqual([
      { action: 'publish_report', target: `week of ${week}`, actor: 'Ghost' },
    ])
    const listed = (
      await rowsAs(db, ghost, 'select w::text as week from public.ghost_missed_report_weeks() as w')
    ).map((row) => row.week)
    expect(listed).not.toContain(week)
  })

  it('gives a late report for the week that just ended a recap post, and an older one none', async () => {
    await checkin(alice, 30)
    const recaps = async () =>
      (await db.query(`select recap_week::text as week from public.posts where kind = 'recap'`))
        .rows
    const lastWeek = await monday(1)
    await rowsAs(db, ghost, 'select public.admin_publish_missed_report($1::date)', [lastWeek])
    expect(await recaps()).toEqual([{ week: lastWeek }])
    const older = await monday(3)
    await rowsAs(db, ghost, 'select public.admin_publish_missed_report($1::date)', [older])
    expect(
      (await db.query('select 1 from public.weekly_reports where week_start = $1', [older])).rows,
    ).toHaveLength(1)
    expect(await recaps()).toEqual([{ week: lastWeek }])
  })

  it('refuses the current week, a future week, a day that is not a Monday and a missing week', async () => {
    const publish = (week) =>
      asUser(db, ghost, 'select public.admin_publish_missed_report($1::date)', [week])
    await expect(publish(await monday(0))).rejects.toThrow(/only a finished week/)
    await expect(publish(await monday(-1))).rejects.toThrow(/only a finished week/)
    await expect(publish(null)).rejects.toThrow(/only a finished week/)
    const tuesday = (await db.query(`select (public.current_report_week() - 6)::text as day`))
      .rows[0].day
    await expect(publish(tuesday)).rejects.toThrow(/must start on a Monday/)
    expect(await log()).toEqual([])
  })

  it('is for the Ghost alone, and a member still cannot call publish_weekly_report', async () => {
    const week = await monday(2)
    for (const user of [alice, dana]) {
      await expect(
        asUser(db, user, 'select public.admin_publish_missed_report($1::date)', [week]),
      ).rejects.toThrow(ONLY_ADMIN)
      await expect(
        asUser(db, user, 'select * from public.ghost_missed_report_weeks()'),
      ).rejects.toThrow(ONLY_ADMIN)
    }
    await expect(
      asUser(db, ghost, 'select public.publish_weekly_report($1::date)', [week]),
    ).rejects.toThrow(DENIED)
    await expect(
      asAnon(db, 'select public.admin_publish_missed_report($1::date)', [week]),
    ).rejects.toThrow(DENIED)
  })
})

describe('what the Ghost still cannot see', () => {
  it('reads no body metrics even through the new functions', async () => {
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, is_join, weight_kg) values ($1, true, 80)',
      [alice],
    )
    const rows = await rowsAs(db, ghost, 'select * from public.ghost_member_overview()')
    expect(JSON.stringify(rows)).not.toMatch(/weight|waist|body_fat/)
    expect(await rowsAs(db, ghost, 'select * from public.body_checkins')).toEqual([])
  })

  it('keeps photo posts deletable by the Ghost, and logs it', async () => {
    const post = (
      await asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, showing_off_category, photo_path)
         values ($1, 'showing_off', 'hair', $2) returning id`,
        [alice, photoPath(alice)],
      )
    ).rows[0].id
    await asUser(db, ghost, 'delete from public.posts where id = $1', [post])
    expect((await log()).map((row) => row.action)).toEqual(['delete_post'])
  })
})
