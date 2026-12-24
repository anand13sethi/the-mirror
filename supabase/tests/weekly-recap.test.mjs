// @vitest-environment node
// Tests for the weekly recap (20261226124000_weekly_recap.sql, D-59): a recap post appears when a
// weekly report is stored, with awards from behaviour only, ties shared, and no author, no
// notification and no credit. Run against PGlite like the other database tests. All names are fake.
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

const DENIED = /permission denied/
const CHECK = /violates check constraint/

let db
let alice
let bob
let cara
let ghost
let week // the Monday of last IST week, a week that has just ended

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

const q = (sql, params) => db.query(sql, params)
const day = (offset) =>
  q(`select ($1::date + $2::int)::text as d`, [week, offset]).then((r) => r.rows[0].d)

beforeEach(async () => {
  await resetData(db)
  await q('truncate public.weekly_reports')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  cara = await createUser(db, { name: 'Cara', email: 'cara.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  for (const user of [alice, bob, cara]) await makeMember(db, user)
  await makeAdmin(db, ghost)
  week = (await q(`select (public.week_start(public.ist_today()) - 7)::text as w`)).rows[0].w
  await q('delete from public.notifications')
})

function member(userId, name, { sleep = 0, workout = 0, steps = 0, streak = 0 } = {}) {
  return {
    user_id: userId,
    display_name: name,
    sleep_days: sleep,
    workout_days: workout,
    steps_days: steps,
    targets_hit: 0,
    score: 0,
    streak,
  }
}

/** Stores a report the way the publisher does, and returns the recap's awards by key. */
async function publish(payload, weekStart = week) {
  await q(`insert into public.weekly_reports (week_start, payload) values ($1, $2::jsonb)`, [
    weekStart,
    JSON.stringify(payload),
  ])
  const { rows } = await q(`select recap_awards from public.posts where kind = 'recap'`)
  if (rows.length === 0) return null
  return Object.fromEntries(rows[0].recap_awards.map((a) => [a.award, a]))
}

const names = (award) => award.winners.map((w) => w.name)

async function checkin(user, offset, fields = {}) {
  await q(
    `insert into public.daily_checkins (user_id, day, sleep_hours, workout, steps_k)
     values ($1, $2::date, $3, $4, $5)`,
    [user, await day(offset), fields.sleep ?? 7, fields.workout ?? false, fields.steps ?? 1],
  )
}

describe('the recap post', () => {
  it('appears when a report is stored, with no author, no text and the week it is for', async () => {
    await publish([member(alice, 'Alice')])
    const { rows } = await q(
      `select author_id, kind, body, photo_path, recap_week::text as week, recap_awards from public.posts`,
    )
    expect(rows).toEqual([
      {
        author_id: null,
        kind: 'recap',
        body: '',
        photo_path: null,
        week,
        recap_awards: [],
      },
    ])
  })

  it('is made once per week, however the report is stored again', async () => {
    await publish([member(alice, 'Alice')])
    await q(
      `insert into public.weekly_reports (week_start, payload) values ($1, '[]') on conflict do nothing`,
      [week],
    )
    const { rows } = await q(`select count(*)::int as n from public.posts where kind = 'recap'`)
    expect(rows[0].n).toBe(1)
  })

  it('is skipped for a week that ended long ago, so an old report never lands on top of the feed', async () => {
    const old = (await q(`select (public.week_start(public.ist_today()) - 70)::text as w`)).rows[0]
      .w
    expect(await publish([member(alice, 'Alice')], old)).toBeNull()
  })

  it('is read by members and the Ghost, and made by nobody else', async () => {
    await publish([member(alice, 'Alice')])
    for (const user of [alice, bob, ghost]) {
      const rows = await rowsAs(db, user, `select kind from public.posts where kind = 'recap'`)
      expect(rows).toHaveLength(1)
    }
    await expect(
      asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, recap_week, recap_awards) values (null, 'recap', $1, '[]')`,
        [week],
      ),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, body) values ($1, 'recap', '')`,
        [alice],
      ),
    ).rejects.toThrow(/row-level security/)
  })

  it('must have no author, a week and awards, and nothing else (the kind rules)', async () => {
    const bad = (sql, params) => q(sql, params)
    await expect(
      bad(
        `insert into public.posts (author_id, kind, recap_week, recap_awards) values ($1, 'recap', $2, '[]')`,
        [alice, week],
      ),
    ).rejects.toThrow(CHECK)
    await expect(
      bad(`insert into public.posts (kind, recap_week) values ('recap', $1)`, [week]),
    ).rejects.toThrow(CHECK)
    await expect(
      bad(`insert into public.posts (kind, recap_awards, recap_week) values ('recap', '{}', $1)`, [
        week,
      ]),
    ).rejects.toThrow(CHECK)
    await expect(
      bad(
        `insert into public.posts (author_id, kind, update_category, body, recap_week, recap_awards) values ($1, 'update', 'general', 'x', $2, '[]')`,
        [alice, week],
      ),
    ).rejects.toThrow(CHECK)
    await expect(
      bad(
        `insert into public.posts (author_id, kind, update_category, body) values (null, 'update', 'general', 'x')`,
      ),
    ).rejects.toThrow(CHECK)
  })

  it('can be reacted to and commented on by members, and deleted by the Ghost only', async () => {
    await publish([member(alice, 'Alice')])
    const id = (await q(`select id from public.posts where kind = 'recap'`)).rows[0].id
    await asUser(
      db,
      bob,
      `insert into public.reactions (post_id, user_id, emoji) values ($1, $2, '🔥')`,
      [id, bob],
    )
    await asUser(
      db,
      bob,
      `insert into public.comments (post_id, author_id, body) values ($1, $2, 'ha')`,
      [id, bob],
    )
    expect(
      (await asUser(db, alice, 'delete from public.posts where id = $1', [id])).affectedRows,
    ).toBe(0)
    expect(
      (await asUser(db, ghost, 'delete from public.posts where id = $1', [id])).affectedRows,
    ).toBe(1)
  })

  it('sends no new-post notification, and nobody is notified about reacting to it', async () => {
    await publish([member(alice, 'Alice')])
    const id = (await q(`select id from public.posts where kind = 'recap'`)).rows[0].id
    await asUser(
      db,
      bob,
      `insert into public.reactions (post_id, user_id, emoji) values ($1, $2, '🔥')`,
      [id, bob],
    )
    await asUser(
      db,
      bob,
      `insert into public.comments (post_id, author_id, body) values ($1, $2, 'ha')`,
      [id, bob],
    )
    // Publishing already told every member through the weekly_report notification; nothing else.
    const { rows } = await q('select distinct kind from public.notifications')
    expect(rows).toEqual([{ kind: 'weekly_report' }])
  })

  it('still sends thread replies and mentions in its comments, never a comment to an author', async () => {
    await publish([member(alice, 'Alice')])
    const id = (await q(`select id from public.posts where kind = 'recap'`)).rows[0].id
    await q("delete from public.notifications where kind = 'weekly_report'")
    await asUser(
      db,
      bob,
      `insert into public.comments (post_id, author_id, body) values ($1, $2, 'ha')`,
      [id, bob],
    )
    await asUser(
      db,
      alice,
      `insert into public.comments (post_id, author_id, body, mention_ids)
       values ($1, $2, 'same', array[$3]::uuid[])`,
      [id, alice, cara],
    )
    const { rows } = await q(
      'select recipient_id, kind, actor_id from public.notifications order by kind',
    )
    expect(rows).toEqual([
      { recipient_id: cara, kind: 'mention', actor_id: alice },
      { recipient_id: bob, kind: 'thread_reply', actor_id: alice },
    ])
  })

  it('is cleared with its week by the nightly purge', async () => {
    await publish([member(alice, 'Alice')])
    await q(`update public.posts set created_at = now() - interval '2 years' where kind = 'recap'`)
    await q('select public.purge_expired_history(public.ist_today())')
    expect(
      (await q(`select count(*)::int as n from public.posts where kind = 'recap'`)).rows[0].n,
    ).toBe(0)
  })
})

describe('the awards', () => {
  it('Most consistent goes to the most check-in days, whatever was logged', async () => {
    for (const offset of [0, 1, 2]) await checkin(alice, offset)
    for (const offset of [0, 1]) await checkin(bob, offset, { sleep: null })
    const awards = await publish([member(alice, 'Alice'), member(bob, 'Bob'), member(cara, 'Cara')])
    expect(awards.most_consistent).toMatchObject({ value: 3 })
    expect(names(awards.most_consistent)).toEqual(['Alice'])
  })

  it('shares an award between members who tie, and lists them by name', async () => {
    for (const user of [alice, bob]) for (const offset of [0, 1]) await checkin(user, offset)
    const awards = await publish([member(alice, 'Alice'), member(bob, 'Bob'), member(cara, 'Cara')])
    expect(names(awards.most_consistent)).toEqual(['Alice', 'Bob'])
  })

  it('leaves an award out when everyone ties, so nobody stands out', async () => {
    for (const user of [alice, bob, cara]) await checkin(user, 0)
    const awards = await publish([member(alice, 'Alice'), member(bob, 'Bob'), member(cara, 'Cara')])
    expect(awards.most_consistent).toBeUndefined()
  })

  it('leaves an award out when nobody did anything', async () => {
    const awards = await publish([member(alice, 'Alice'), member(bob, 'Bob')])
    expect(awards).toEqual({})
  })

  it('Streak keeper needs a streak of at least two weeks', async () => {
    let awards = await publish([
      member(alice, 'Alice', { streak: 1 }),
      member(bob, 'Bob', { streak: 0 }),
    ])
    expect(awards.streak_keeper).toBeUndefined()
    await q('truncate public.weekly_reports')
    await q('delete from public.posts where kind = $1', ['recap'])
    awards = await publish([
      member(alice, 'Alice', { streak: 4 }),
      member(bob, 'Bob', { streak: 2 }),
    ])
    expect(awards.streak_keeper).toMatchObject({ value: 4 })
    expect(names(awards.streak_keeper)).toEqual(['Alice'])
  })

  it('Sleep champion goes to the most nights of 7 hours or more', async () => {
    const awards = await publish([
      member(alice, 'Alice', { sleep: 5 }),
      member(bob, 'Bob', { sleep: 6 }),
      member(cara, 'Cara', { sleep: 2 }),
    ])
    expect(awards.sleep_champion).toMatchObject({ value: 6 })
    expect(names(awards.sleep_champion)).toEqual(['Bob'])
  })

  it('Couch MVP goes to the fewest days over the steps target, and is left out when all are level', async () => {
    let awards = await publish([
      member(alice, 'Alice', { steps: 4 }),
      member(bob, 'Bob', { steps: 0 }),
      member(cara, 'Cara', { steps: 2 }),
    ])
    expect(awards.couch_mvp).toMatchObject({ value: 0 })
    expect(names(awards.couch_mvp)).toEqual(['Bob'])
    await q('truncate public.weekly_reports')
    await q('delete from public.posts where kind = $1', ['recap'])
    awards = await publish([member(alice, 'Alice', { steps: 1 }), member(bob, 'Bob', { steps: 1 })])
    expect(awards.couch_mvp).toBeUndefined()
  })

  it('Most-hyped post counts reactions from other people on posts made that week, and links the post', async () => {
    const insertPost = async (author, offset, body) =>
      (
        await q(
          `insert into public.posts (author_id, kind, update_category, body, created_at)
           values ($1, 'update', 'general', $2, ($3::date + $4::int + time '12:00') at time zone 'Asia/Kolkata') returning id`,
          [author, body, week, offset],
        )
      ).rows[0].id
    const alicePost = await insertPost(alice, 1, 'a')
    const bobPost = await insertPost(bob, 2, 'b')
    const oldPost = await insertPost(cara, -3, 'last week')
    const react = (post, user, emoji) =>
      q(`insert into public.reactions (post_id, user_id, emoji) values ($1, $2, $3)`, [
        post,
        user,
        emoji,
      ])
    await react(alicePost, bob, '🔥')
    await react(alicePost, cara, '💪')
    await react(alicePost, alice, '👏') // her own reaction does not count
    await react(bobPost, alice, '🔥')
    for (const emoji of ['🔥', '💪', '👏', '😂']) await react(oldPost, bob, emoji) // the wrong week
    const awards = await publish([member(alice, 'Alice'), member(bob, 'Bob'), member(cara, 'Cara')])
    expect(awards.most_hyped).toMatchObject({ value: 2 })
    expect(awards.most_hyped.winners).toEqual([{ name: 'Alice', post_id: alicePost }])
  })

  it('never uses body metrics or ratings, and names nobody but the winners', async () => {
    await q(
      `insert into public.body_checkins (user_id, is_join, weight_kg, waist_cm, body_fat_pct) values ($1, true, 70, 80, 15)`,
      [alice],
    )
    const awards = await publish([member(alice, 'Alice', { sleep: 3 }), member(bob, 'Bob')])
    const text = JSON.stringify(awards)
    expect(text).not.toMatch(/weight|waist|body_fat|rating|@/)
    expect(Object.keys(awards)).toEqual(['sleep_champion'])
  })

  it('orders the awards the way the card shows them, the roast last', async () => {
    for (const offset of [0, 1]) await checkin(alice, offset)
    await publish([
      member(alice, 'Alice', { sleep: 3, steps: 3, streak: 3 }),
      member(bob, 'Bob', { sleep: 1, steps: 0, streak: 2 }),
    ])
    const { rows } = await q(`select recap_awards from public.posts where kind = 'recap'`)
    expect(rows[0].recap_awards.map((a) => a.award)).toEqual([
      'most_consistent',
      'streak_keeper',
      'sleep_champion',
      'couch_mvp',
    ])
  })

  it('cannot be called by a client', async () => {
    await expect(
      asUser(db, alice, `select public.weekly_awards($1::date, '[]'::jsonb)`, [week]),
    ).rejects.toThrow(DENIED)
  })
})
