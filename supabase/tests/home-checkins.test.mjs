// @vitest-environment node
// Tests for the Home and check-in migrations (20261226130000_checkin_cutoff.sql,
// 20261226131000_report_and_reminder_times.sql and 20261226132000_home_functions.sql), run against
// PGlite with the same harness as rls.test.mjs. No Docker and no network. Fake names only.
//
// The clock cannot be faked, so the cut-off edges are tested on the pure functions that take an
// instant, and the trigger is tested twice: once with the real clock (whichever side of 23:55 IST
// the run happens to be on) and once with the window forced open or closed.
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
  photoPath,
  resetData,
  rowsAs,
} from './harness.mjs'

const DENIED = /permission denied/
const NOT_MEMBER = /only members and admins/
const CLOSED = /closed at 11:55 PM IST/
const RLS = /row-level security|violates row-level/

const migration = (name) =>
  readFileSync(join(import.meta.dirname, '..', 'migrations', name), 'utf8')

let db
let alice // member
let bob // member
let cara // member
let dana // signed in, waiting
let ghost // the admin

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  await db.query('truncate public.weekly_reports')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  cara = await createUser(db, { name: 'Cara', email: 'cara.fake@example.test' })
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  await createUser(db, { name: 'Eli', email: 'eli.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  for (const user of [alice, bob, cara]) await makeMember(db, user)
  await makeAdmin(db, ghost)
})

const q = (sql, params) => db.query(sql, params)

/** Runs `body` with a function temporarily replaced (as the owner), then puts the original back. */
async function withReplaced(signature, replacement, body) {
  const { rows } = await q(`select pg_get_functiondef('${signature}'::regprocedure) as def`)
  await db.exec(replacement)
  try {
    await body()
  } finally {
    await db.exec(rows[0].def)
  }
}

const ALWAYS_OPEN = `create or replace function public.checkin_is_open(p_at timestamptz default now())
  returns boolean language sql stable set search_path = '' as $$ select true $$`
const ALWAYS_CLOSED = `create or replace function public.checkin_is_open(p_at timestamptz default now())
  returns boolean language sql stable set search_path = '' as $$ select false $$`

const insertToday = (user) =>
  asUser(db, user, 'insert into public.daily_checkins (user_id, sleep_hours) values ($1, 7.5)', [
    user,
  ])

const checkinCount = async () =>
  (await q('select count(*)::int as n from public.daily_checkins')).rows[0].n

describe('the check-in window: 23:55 IST', () => {
  // Monday 2 November 2026. IST is UTC+5:30, so 23:55 IST is 18:25 UTC.
  const closes = async (day) =>
    (await q('select public.checkin_closes_at($1::date)::text as t', [day])).rows[0].t
  const open = async (instant) =>
    (await q('select public.checkin_is_open($1::timestamptz) as open', [instant])).rows[0].open

  it('closes a day at 23:55 IST, which is 18:25 UTC', async () => {
    expect(await closes('2026-11-02')).toBe('2026-11-02 18:25:00+00')
  })

  it('accepts 23:54:59, rejects 23:55:00, and opens a new day at 00:00', async () => {
    expect(await open('2026-11-02T18:24:59Z')).toBe(true) // 23:54:59 IST
    expect(await open('2026-11-02T18:25:00Z')).toBe(false) // 23:55:00 IST
    expect(await open('2026-11-02T18:29:59Z')).toBe(false) // 23:59:59 IST
    expect(await open('2026-11-02T18:30:00Z')).toBe(true) // 00:00:00 IST, Tuesday
  })

  it('is open all day long before the cut-off', async () => {
    expect(await open('2026-11-02T00:00:00Z')).toBe(true) // 05:30 IST
    expect(await open('2026-11-02T17:30:00Z')).toBe(true) // 23:00 IST, the reminder
  })

  it('reads the IST day, whatever the session time zone is', async () => {
    for (const zone of ['UTC', 'America/Los_Angeles']) {
      await q(`set time zone '${zone}'`)
      expect(await open('2026-11-02T18:24:59Z')).toBe(true)
      expect(await open('2026-11-02T18:25:00Z')).toBe(false)
    }
    await q('reset time zone')
  })

  it('saves today as a member while the window is open, and refuses with a clear error once closed', async () => {
    // The real clock: either side of 23:55 IST is valid, so both are asserted from the same source.
    const now = new Date()
    const ist = new Date(now.getTime() + 330 * 60_000)
    const minute = ist.getUTCHours() * 60 + ist.getUTCMinutes()
    if (minute === 23 * 60 + 54 || minute === 23 * 60 + 55) return // too close to the edge to judge
    if (minute < 23 * 60 + 55) {
      await insertToday(alice)
      expect(await checkinCount()).toBe(1)
    } else {
      await expect(insertToday(alice)).rejects.toThrow(CLOSED)
      expect(await checkinCount()).toBe(0)
    }
  })

  it('accepts a member while the window is open', async () => {
    await withReplaced('public.checkin_is_open(timestamptz)', ALWAYS_OPEN, async () => {
      await insertToday(alice)
      expect(await checkinCount()).toBe(1)
    })
  })

  it('refuses a member once it has closed, with its own error code', async () => {
    await withReplaced('public.checkin_is_open(timestamptz)', ALWAYS_CLOSED, async () => {
      const error = await insertToday(alice).catch((caught) => caught)
      expect(error.message).toMatch(CLOSED)
      expect(error.code).toBe('MR001')
      expect(await checkinCount()).toBe(0)
    })
  })

  it('refuses everyone who is not the owner once it has closed, with no save and no post', async () => {
    await withReplaced('public.checkin_is_open(timestamptz)', ALWAYS_CLOSED, async () => {
      for (const user of [bob, ghost, dana]) {
        await expect(insertToday(user)).rejects.toThrow(CLOSED)
      }
      expect(await checkinCount()).toBe(0)
      expect((await q('select count(*)::int as n from public.posts')).rows[0].n).toBe(0)
    })
  })

  it('does not hold the owner to it, so data can still be repaired by hand', async () => {
    await withReplaced('public.checkin_is_open(timestamptz)', ALWAYS_CLOSED, async () => {
      await q('insert into public.daily_checkins (user_id) values ($1)', [alice])
      expect(await checkinCount()).toBe(1)
    })
  })

  it('leaves other days to the insert policy, open or closed', async () => {
    for (const replacement of [ALWAYS_OPEN, ALWAYS_CLOSED]) {
      await withReplaced('public.checkin_is_open(timestamptz)', replacement, async () => {
        await expect(
          asUser(
            db,
            alice,
            'insert into public.daily_checkins (user_id, day) values ($1, public.ist_today() - 1)',
            [alice],
          ),
        ).rejects.toThrow(RLS)
      })
    }
  })

  it('keeps one save per day and no edits after the cut-off rule is added', async () => {
    await withReplaced('public.checkin_is_open(timestamptz)', ALWAYS_OPEN, async () => {
      await insertToday(alice)
      await expect(insertToday(alice)).rejects.toThrow(/duplicate key|unique/)
      await expect(
        asUser(db, alice, 'update public.daily_checkins set sleep_hours = 9'),
      ).rejects.toThrow(DENIED)
    })
  })

  it('has a trigger on daily_checkins, and no client can call the helpers', async () => {
    const { rows } = await q(
      `select t.tgname from pg_trigger t
       where t.tgrelid = 'public.daily_checkins'::regclass and not t.tgisinternal
       order by t.tgname`,
    )
    expect(rows.map((row) => row.tgname)).toContain('daily_checkins_cutoff')
    for (const sql of [
      "select public.checkin_closes_at('2026-11-02')",
      'select public.checkin_is_open()',
    ]) {
      await expect(asUser(db, alice, sql)).rejects.toThrow(DENIED)
      await expect(asAnon(db, sql)).rejects.toThrow(DENIED)
    }
  })
})

describe('the Sunday report and the reminder', () => {
  const block = (name) => {
    const text = migration(name)
    const parts = text.split('-- pg-cron:begin\n')
    expect(parts).toHaveLength(2)
    return parts[1].split('-- pg-cron:end\n')[0]
  }
  const NAME = '20261226131000_report_and_reminder_times.sql'

  it('publishes at the minute the check-in window closes, so it waits for every check-in', async () => {
    const { rows } = await q(
      `select public.checkin_closes_at('2026-11-08')::text as closes,
              pg_get_functiondef('public.publish_weekly_report(date)'::regprocedure) as def`,
    )
    expect(rows[0].closes).toBe('2026-11-08 18:25:00+00') // Sunday, 23:55 IST
    expect(rows[0].def).toContain('public.checkin_closes_at(p_week + 6)')
    expect(rows[0].def).not.toContain("time '23:00'")
  })

  it('still refuses a week that is not over, and publishes a past one', async () => {
    const notOver = (await q('select public.week_start(public.ist_today() + 7)::text as w')).rows[0]
      .w
    await expect(q('select public.publish_weekly_report($1::date)', [notOver])).rejects.toThrow(
      /not over yet/,
    )
    const stored = await q('select public.publish_weekly_report($1::date) as stored', [
      '2026-11-02',
    ])
    expect(stored.rows[0].stored).toBe(true)
  })

  it('keeps the privileges: no client can publish', async () => {
    await expect(
      asUser(db, alice, 'select public.publish_weekly_report($1::date)', ['2026-11-02']),
    ).rejects.toThrow(DENIED)
    await expect(
      asAnon(db, 'select public.publish_weekly_report($1::date)', ['2026-11-02']),
    ).rejects.toThrow(DENIED)
  })

  it('names the week that ends on that Sunday, at 23:55 IST and until midnight', async () => {
    // current_report_week() is week_start(ist_today()); the same expression at fixed instants.
    const week = async (instant) =>
      (
        await q(
          `select public.week_start((($1::timestamptz) at time zone 'Asia/Kolkata')::date)::text as w`,
          [instant],
        )
      ).rows[0].w
    expect(await week('2026-11-08T18:25:00Z')).toBe('2026-11-02') // Sunday 23:55 IST
    expect(await week('2026-11-08T18:29:59Z')).toBe('2026-11-02') // Sunday 23:59:59 IST
    expect(await week('2026-11-08T18:30:00Z')).toBe('2026-11-09') // Monday 00:00 IST
    const { rows } = await q(
      `select pg_get_functiondef('public.current_report_week()'::regprocedure) as def`,
    )
    expect(rows[0].def).toContain('public.week_start(public.ist_today())')
  })

  it('reschedules both jobs in a guarded pg_cron block, in UTC', async () => {
    const text = block(NAME)
    expect(text).toContain(
      "if exists (select 1 from pg_available_extensions where name = 'pg_cron')",
    )
    expect(text).toContain("'checkin-reminders', '30 17 * * *'")
    expect(text).toContain("'publish-weekly-report',\n      '25 18 * * 0'")
    expect(text).toContain('send_checkin_reminders')
    expect(text).toContain('publish_weekly_report(public.current_report_week())')
    // 17:30 UTC is 23:00 IST and 18:25 UTC is 23:55 IST.
    const { rows } = await q(
      `select ((timestamptz '2026-11-08 17:30+00') at time zone 'Asia/Kolkata')::time::text as reminder,
              ((timestamptz '2026-11-08 18:25+00') at time zone 'Asia/Kolkata')::time::text as report`,
    )
    expect(rows[0]).toEqual({ reminder: '23:00:00', report: '23:55:00' })
  })

  it('skips the pg_cron block where pg_cron is not installed, so the migration still runs', async () => {
    const available = await q(
      `select count(*)::int as n from pg_available_extensions where name = 'pg_cron'`,
    )
    expect(available.rows[0].n).toBe(0)
    await expect(db.exec(block(NAME))).resolves.toBeDefined()
    const schema = await q(`select count(*)::int as n from pg_namespace where nspname = 'cron'`)
    expect(schema.rows[0].n).toBe(0)
  })

  it('has exactly one reminder job in the whole migration set', async () => {
    // The old 22:00 job is replaced by name, not left beside the new one.
    expect(migration(NAME).match(/cron\.schedule\(\s*'checkin-reminders'/g)).toHaveLength(1)
  })

  it('sends the one reminder to members who have not checked in, once a day', async () => {
    await q('insert into public.daily_checkins (user_id) values ($1)', [alice])
    expect((await q('select public.send_checkin_reminders() as n')).rows[0].n).toBe(2)
    expect((await q('select public.send_checkin_reminders() as n')).rows[0].n).toBe(0)
  })
})

describe('who checked in today', () => {
  const list = (user) => rowsAs(db, user, 'select * from public.checked_in_today()')

  it('lists every member by name with a yes or no', async () => {
    await q(
      'insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k) values ($1, 6, true, 9)',
      [alice],
    )
    const rows = await list(bob)
    expect(rows).toEqual([
      { user_id: alice, display_name: 'Alice', checked_in: true },
      { user_id: bob, display_name: 'Bob', checked_in: false },
      { user_id: cara, display_name: 'Cara', checked_in: false },
    ])
  })

  it('returns no sleep, workout or steps, and no body data', async () => {
    await q(
      'insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k) values ($1, 6.25, true, 9.75)',
      [alice],
    )
    await q(
      'insert into public.body_checkins (user_id, weight_kg, waist_cm, body_fat_pct) values ($1, 81.5, 90, 20)',
      [alice],
    )
    const rows = await list(bob)
    expect(Object.keys(rows[0]).sort()).toEqual(['checked_in', 'display_name', 'user_id'])
    expect(JSON.stringify(rows)).not.toMatch(/6\.25|9\.75|81\.5|@|example\.test/)
  })

  it('counts only today: yesterday and tomorrow do not make someone checked in', async () => {
    await q(
      'insert into public.daily_checkins (user_id, day) values ($1, public.ist_today() - 1)',
      [alice],
    )
    await q(
      'insert into public.daily_checkins (user_id, day) values ($1, public.ist_today() + 1)',
      [bob],
    )
    expect((await list(cara)).map((row) => row.checked_in)).toEqual([false, false, false])
  })

  it('does not list the Ghost, and the Ghost can read the list', async () => {
    const rows = await list(ghost)
    expect(rows.map((row) => row.display_name)).toEqual(['Alice', 'Bob', 'Cara'])
  })

  it('refuses a signed-in person who is not a member, and a visitor', async () => {
    await expect(list(dana)).rejects.toThrow(NOT_MEMBER)
    await expect(asAnon(db, 'select * from public.checked_in_today()')).rejects.toThrow(DENIED)
  })
})

describe('this week so far', () => {
  const standings = (user) => rowsAs(db, user, 'select * from public.weekly_live_standings()')
  const monday = 'public.week_start(public.ist_today())'

  async function seed(user, days, values) {
    for (let i = 0; i < days; i += 1) {
      await q(
        `insert into public.daily_checkins (user_id, day, sleep_hours, workout, steps_k)
         values ($1, ${monday} + ${i}, $2, $3, $4)`,
        [user, values.sleep ?? null, values.workout ?? null, values.steps ?? null],
      )
    }
  }

  it('is the published report counting, applied to the current IST week', async () => {
    await seed(alice, 3, { sleep: 7, workout: true, steps: 8 })
    await seed(bob, 1, { sleep: 6.9, workout: true })
    const { rows: live } = await q(
      `select user_id, display_name, sleep_days, workout_days, steps_days, targets_hit, score
       from public.weekly_metrics_for(${monday}) order by targets_hit desc, score desc, display_name, user_id`,
    )
    const rows = await standings(cara)
    expect(rows).toEqual(live)
    const byName = Object.fromEntries(rows.map((row) => [row.display_name, row]))
    expect(byName.Alice).toMatchObject({
      sleep_days: 3,
      workout_days: 3,
      steps_days: 3,
      targets_hit: 2,
    })
    expect(byName.Bob).toMatchObject({
      sleep_days: 0,
      workout_days: 1,
      steps_days: 0,
      targets_hit: 0,
    })
    expect(rows[0].display_name).toBe('Alice') // most targets first
  })

  it('calls the report counting instead of writing the rules again', async () => {
    const { rows } = await q(
      `select pg_get_functiondef('public.weekly_live_standings()'::regprocedure) as def`,
    )
    expect(rows[0].def).toContain('public.weekly_metrics_for(')
    expect(rows[0].def).not.toMatch(/sleep_hours|steps_k|daily_checkins/)
  })

  it('counts a workout post as the report does', async () => {
    await q(
      `insert into public.posts (author_id, kind, update_category, body)
       values ($1, 'update', 'workout', 'Ran')`,
      [cara],
    )
    const row = (await standings(alice)).find((entry) => entry.display_name === 'Cara')
    expect(row.workout_days).toBe(1)
  })

  it('has sleep, workout and steps only: no body data, no email', async () => {
    await q(
      'insert into public.body_checkins (user_id, weight_kg, waist_cm, body_fat_pct) values ($1, 81.5, 90, 20)',
      [alice],
    )
    const rows = await standings(bob)
    expect(Object.keys(rows[0]).sort()).toEqual(
      [
        'display_name',
        'sleep_days',
        'steps_days',
        'targets_hit',
        'score',
        'user_id',
        'workout_days',
      ].sort(),
    )
    expect(JSON.stringify(rows)).not.toMatch(/81\.5|weight|waist|@|example\.test/)
  })

  it('is read by members and the Ghost, and refused to anyone else', async () => {
    expect(await standings(alice)).toHaveLength(3)
    expect(await standings(ghost)).toHaveLength(3)
    await expect(standings(dana)).rejects.toThrow(NOT_MEMBER)
    await expect(asAnon(db, 'select * from public.weekly_live_standings()')).rejects.toThrow(DENIED)
  })
})

describe('the numbers Home shows', () => {
  const counts = async (user) => (await rowsAs(db, user, 'select * from public.home_counts()'))[0]

  async function showingOff(author) {
    return (
      await asUser(
        db,
        author,
        `insert into public.posts (author_id, kind, showing_off_category, photo_path)
         values ($1, 'showing_off', 'hair', $2) returning id`,
        [author, photoPath(author)],
      )
    ).rows[0].id
  }

  async function propose(by, candidate) {
    return (await asUser(db, by, 'select public.propose_member($1) as id', [candidate])).rows[0].id
  }

  it('is zero everywhere on a quiet day, except the people at the door', async () => {
    expect(await counts(alice)).toEqual({
      waiting_count: 2,
      open_vote_count: 0,
      pending_rating_count: 0,
      unread_count: 0,
    })
  })

  it('agrees with the four lists it replaces', async () => {
    const proposal = await propose(alice, dana)
    await showingOff(bob)
    await asUser(db, cara, 'select public.vote_on_proposal($1, true)', [proposal])
    for (const user of [alice, bob, cara]) {
      const row = await counts(user)
      const waiting = await rowsAs(db, user, 'select * from public.waiting_accounts()')
      const votes = (
        await rowsAs(db, user, 'select * from public.membership_proposal_list()')
      ).filter((p) => p.status === 'pending' && p.my_vote === null)
      const pending = await rowsAs(db, user, 'select * from public.pending_ratings(50)')
      const unread = (await rowsAs(db, user, 'select * from public.notification_list()')).filter(
        (n) => n.read_at === null,
      )
      expect(row).toEqual({
        waiting_count: waiting.length,
        open_vote_count: votes.length,
        pending_rating_count: pending.length,
        unread_count: unread.length,
      })
    }
    // Spot check the numbers themselves: Alice proposed and has not voted, Cara has voted, Bob
    // wrote the Showing Off post. The proposal told Bob and Cara, and the post told Alice and Cara.
    expect(await counts(alice)).toEqual({
      waiting_count: 2,
      open_vote_count: 1,
      pending_rating_count: 1,
      unread_count: 1,
    })
    expect(await counts(bob)).toEqual({
      waiting_count: 2,
      open_vote_count: 1,
      pending_rating_count: 0,
      unread_count: 1,
    })
    expect(await counts(cara)).toEqual({
      waiting_count: 2,
      open_vote_count: 0,
      pending_rating_count: 1,
      unread_count: 2,
    })
  })

  it('goes down when the member votes, rates and reads', async () => {
    const proposal = await propose(alice, dana)
    const post = await showingOff(bob)
    expect(await counts(cara)).toMatchObject({
      open_vote_count: 1,
      pending_rating_count: 1,
      unread_count: 2,
    })
    await asUser(db, cara, 'select public.vote_on_proposal($1, false)', [proposal])
    await asUser(db, cara, 'select public.rate_post($1, 4, 4, 4)', [post])
    await asUser(db, cara, 'select public.mark_notifications_read()')
    expect(await counts(cara)).toMatchObject({
      open_vote_count: 0,
      pending_rating_count: 0,
      unread_count: 0,
    })
  })

  it('counts the waiting list through waiting_accounts(), so a change to that rule applies', async () => {
    const { rows } = await q(
      `select pg_get_functiondef('public.home_counts()'::regprocedure) as def`,
    )
    expect(rows[0].def).toContain('public.waiting_accounts()')
    // Replace the waiting rule with "nobody waits" and the count follows it.
    await withReplaced(
      'public.waiting_accounts()',
      `create or replace function public.waiting_accounts()
       returns table (id uuid, display_name text, created_at timestamptz, has_pending_proposal boolean)
       language sql stable security definer set search_path = ''
       as $$ select null::uuid, null::text, null::timestamptz, null::boolean where false $$`,
      async () => {
        expect((await counts(alice)).waiting_count).toBe(0)
      },
    )
    expect((await counts(alice)).waiting_count).toBe(2)
  })

  it('gives the Ghost the waiting count and zeros, never an error', async () => {
    await propose(alice, dana)
    await showingOff(bob)
    expect(await counts(ghost)).toEqual({
      waiting_count: 2,
      open_vote_count: 0,
      pending_rating_count: 0,
      unread_count: 0,
    })
  })

  it('counts only confirmed emails as waiting, through the waiting-list rule', async () => {
    await createUser(db, { name: 'Unconfirmed', email: 'fred.fake@example.test', confirmed: false })
    const waiting = await rowsAs(db, alice, 'select display_name from public.waiting_accounts()')
    expect(waiting.map((row) => row.display_name)).not.toContain('Unconfirmed')
    expect((await counts(alice)).waiting_count).toBe(2)
    expect((await counts(ghost)).waiting_count).toBe(2)
  })

  it('is refused to a signed-in person who is not a member, and to a visitor', async () => {
    await expect(counts(dana)).rejects.toThrow(NOT_MEMBER)
    await expect(asAnon(db, 'select * from public.home_counts()')).rejects.toThrow(DENIED)
  })
})

describe('privileges of the new functions', () => {
  const NEW = [
    'checkin_closes_at',
    'checkin_is_open',
    'enforce_checkin_cutoff',
    'checked_in_today',
    'weekly_live_standings',
    'home_counts',
  ]

  it('lets no visitor execute any of them, and signed-in members only the three reads', async () => {
    const { rows } = await q(
      `select p.proname,
              has_function_privilege('anon', p.oid, 'execute') as anon,
              has_function_privilege('authenticated', p.oid, 'execute') as signed_in
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = any($1::text[])
       order by p.proname`,
      [NEW],
    )
    expect(rows).toEqual([
      { proname: 'checked_in_today', anon: false, signed_in: true },
      { proname: 'checkin_closes_at', anon: false, signed_in: false },
      { proname: 'checkin_is_open', anon: false, signed_in: false },
      { proname: 'enforce_checkin_cutoff', anon: false, signed_in: false },
      { proname: 'home_counts', anon: false, signed_in: true },
      { proname: 'weekly_live_standings', anon: false, signed_in: true },
    ])
  })

  it('runs the three reads with an empty search_path', async () => {
    const { rows } = await q(
      `select p.proname, p.prosecdef, p.proconfig
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = any($1::text[]) order by p.proname`,
      [NEW],
    )
    for (const row of rows) {
      expect(row.proconfig).toContain('search_path=""')
    }
    expect(rows.filter((row) => row.prosecdef).map((row) => row.proname)).toEqual([
      'checked_in_today',
      'enforce_checkin_cutoff',
      'home_counts',
      'weekly_live_standings',
    ])
  })
})
