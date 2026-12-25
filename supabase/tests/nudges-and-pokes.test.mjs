// @vitest-environment node
// Behaviour-based nudges and pokes (20261226113000_nudges_and_pokes.sql): streak at risk, comeback,
// and poke. The nudges take the day they judge, so the tests use fixed days: the week of Monday
// 21 December 2026 (Friday the 25th, Saturday the 26th). All names and emails are fake.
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

const FRIDAY = '2026-12-25'
const SATURDAY = '2026-12-26'

let db
let alice
let bob
let cara
let ghost
let outsider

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
  outsider = await createUser(db, { name: 'Outsider', email: 'outsider.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeMember(db, cara)
  await makeAdmin(db, ghost)
  await db.query('delete from public.notifications')
})

/** Saves a check-in for a person on a fixed day (as the owner: clients can only save today's). */
const dayEntry = (userId, day, { workout = false, steps = 0 } = {}) =>
  db.query(
    `insert into public.daily_checkins (user_id, day, sleep_hours, workout, steps_k)
     values ($1, $2, 7, $3, $4)`,
    [userId, day, workout, steps],
  )

const sent = async (kind) =>
  (
    await db.query(
      `select r.display_name as recipient, n.actor_id, n.subject_id
       from public.notifications n join public.profiles r on r.id = n.recipient_id
       where n.kind = $1 order by r.display_name`,
      [kind],
    )
  ).rows

const streakRisk = async (day) =>
  (await db.query('select public.send_streak_risk_nudges($1::date) as n', [day])).rows[0].n

const comeback = async (day) =>
  (await db.query('select public.send_comeback_nudges($1::date) as n', [day])).rows[0].n

describe('streak at risk', () => {
  beforeEach(async () => {
    // Alice has hit both targets (3 workout days, 3 steps days). Bob has nothing. Cara has the
    // workouts but only two steps days.
    for (const day of ['2026-12-21', '2026-12-22', '2026-12-23']) {
      await dayEntry(alice, day, { workout: true, steps: 9 })
      await dayEntry(cara, day, { workout: true, steps: day === '2026-12-23' ? 2 : 9 })
    }
  })

  it('tells members still short of a target on a Friday, and no one else', async () => {
    expect(await streakRisk(FRIDAY)).toBe(2)
    expect((await sent('streak_risk')).map((row) => row.recipient)).toEqual(['Bob', 'Cara'])
  })

  it('names no one: the nudge is about the person alone', async () => {
    await streakRisk(FRIDAY)
    for (const row of await sent('streak_risk')) {
      expect(row.actor_id).toBeNull()
      expect(row.subject_id).toBeNull()
    }
  })

  it('also runs on Saturday, but not on other days', async () => {
    expect(await streakRisk('2026-12-24')).toBe(0)
    expect(await streakRisk('2026-12-27')).toBe(0)
    expect(await streakRisk('2026-12-21')).toBe(0)
    expect(await streakRisk(SATURDAY)).toBe(2)
  })

  it('writes at most one a day per member', async () => {
    expect(await streakRisk(FRIDAY)).toBe(2)
    expect(await streakRisk(FRIDAY)).toBe(0)
  })

  it('counts a workout post as a workout day, like the weekly report', async () => {
    // Bob: three workout posts and three steps days is a hit as well.
    for (const day of ['2026-12-21', '2026-12-22', '2026-12-23']) {
      await dayEntry(bob, day, { workout: false, steps: 9 })
      await db.query(
        `insert into public.posts (author_id, kind, update_category, body, created_at)
         values ($1, 'update', 'workout', 'fake', $2::timestamptz)`,
        [bob, `${day}T12:00:00+05:30`],
      )
    }
    expect(await streakRisk(FRIDAY)).toBe(1)
    expect((await sent('streak_risk')).map((row) => row.recipient)).toEqual(['Cara'])
  })

  it('respects the Nudges switch, and not the Activity switch', async () => {
    await db.query(
      'insert into public.notification_preferences (user_id, nudges) values ($1, false)',
      [bob],
    )
    await db.query(
      'insert into public.notification_preferences (user_id, activity) values ($1, false)',
      [cara],
    )
    await streakRisk(FRIDAY)
    expect((await sent('streak_risk')).map((row) => row.recipient)).toEqual(['Cara'])
  })

  it('is not callable by a client', async () => {
    await expect(asUser(db, alice, 'select public.send_streak_risk_nudges()')).rejects.toThrow(
      /permission denied/,
    )
  })
})

describe('comeback', () => {
  beforeEach(async () => {
    await db.query(`update public.memberships set joined_at = '2026-12-01T00:00:00Z'`)
  })

  /** A check-in on a fixed day, with its post dated to match (the trigger writes it "now"). */
  async function activeOn(userId, day) {
    await dayEntry(userId, day)
    await db.query(
      `update public.posts set created_at = $2::timestamptz
       where author_id = $1 and created_at > now() - interval '1 minute'`,
      [userId, `${day}T12:00:00+05:30`],
    )
  }

  it('tells a member after three days with no post and no check-in, but not before', async () => {
    await activeOn(alice, '2026-12-07')
    await activeOn(bob, '2026-12-09')
    await activeOn(cara, '2026-12-09')
    expect(await comeback('2026-12-09')).toBe(0)
    expect(await comeback('2026-12-10')).toBe(1)
    expect((await sent('comeback')).map((row) => row.recipient)).toEqual(['Alice'])
  })

  it('tells them once, not every day after that', async () => {
    await activeOn(alice, '2026-12-07')
    await activeOn(bob, '2026-12-20')
    await activeOn(cara, '2026-12-20')
    expect(await comeback('2026-12-10')).toBe(1)
    expect(await comeback('2026-12-11')).toBe(0)
    expect(await comeback('2026-12-12')).toBe(0)
  })

  it('tells them again only after they were active and went quiet again', async () => {
    await activeOn(alice, '2026-12-07')
    await activeOn(bob, '2026-12-20')
    await activeOn(cara, '2026-12-20')
    expect(await comeback('2026-12-10')).toBe(1)
    await db.query(
      `update public.notifications set created_at = '2026-12-10T12:00:00+05:30' where kind = 'comeback'`,
    )
    await activeOn(alice, '2026-12-11')
    expect(await comeback('2026-12-13')).toBe(0)
    expect(await comeback('2026-12-14')).toBe(1)
  })

  it('counts a post as activity, and counts a member who never posted from the day they joined', async () => {
    await db.query(
      `insert into public.posts (author_id, kind, update_category, body, created_at)
       values ($1, 'update', 'general', 'fake', '2026-12-09T12:00:00+05:30')`,
      [alice],
    )
    await activeOn(bob, '2026-12-09')
    // Cara never posted: she counts from 1 December.
    expect(await comeback('2026-12-11')).toBe(1)
    expect((await sent('comeback')).map((row) => row.recipient)).toEqual(['Cara'])
  })

  it('respects the Nudges switch and never names anyone', async () => {
    await db.query(
      'insert into public.notification_preferences (user_id, nudges) values ($1, false)',
      [cara],
    )
    await activeOn(alice, '2026-12-20')
    await activeOn(bob, '2026-12-20')
    expect(await comeback('2026-12-22')).toBe(0)
    await db.query('update public.notification_preferences set nudges = true where user_id = $1', [
      cara,
    ])
    expect(await comeback('2026-12-22')).toBe(1)
    expect((await sent('comeback'))[0]).toMatchObject({ recipient: 'Cara', actor_id: null })
  })
})

describe('poke', () => {
  const poke = (userId, target) => asUser(db, userId, 'select public.poke($1)', [target])

  it('tells a friend who has not checked in, naming the poker', async () => {
    await poke(alice, bob)
    const list = await rowsAs(db, bob, 'select * from public.notification_list()')
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ kind: 'poke', actor_name: 'Alice', subject_id: null })
    expect(await rowsAs(db, alice, 'select * from public.notification_list()')).toEqual([])
  })

  it('refuses a friend who has already checked in today', async () => {
    await db.query('insert into public.daily_checkins (user_id, workout) values ($1, true)', [bob])
    await db.query('delete from public.notifications')
    await expect(poke(alice, bob)).rejects.toThrow(/already checked in/)
    expect(await sent('poke')).toEqual([])
  })

  it('allows one poke per pair per IST day, in each direction and for each target', async () => {
    await poke(alice, bob)
    await expect(poke(alice, bob)).rejects.toThrow(/already poked/)
    await poke(bob, alice)
    await poke(alice, cara)
    await poke(cara, bob)
    expect(await sent('poke')).toHaveLength(4)
  })

  it('allows a poke again the next IST day', async () => {
    await poke(alice, bob)
    await db.query(`update public.pokes set day = public.ist_today() - 1`)
    await poke(alice, bob)
    expect(await sent('poke')).toHaveLength(2)
  })

  it('refuses the Ghost, a signed-in non-member, a visitor, yourself, and a non-member target', async () => {
    await expect(poke(ghost, bob)).rejects.toThrow(/only a member can poke/)
    await expect(poke(outsider, bob)).rejects.toThrow(/only a member can poke/)
    await expect(asAnon(db, 'select public.poke($1)', [bob])).rejects.toThrow(/permission denied/)
    await expect(poke(alice, alice)).rejects.toThrow(/cannot poke yourself/)
    await expect(poke(alice, outsider)).rejects.toThrow(/only a member can be poked/)
    await expect(poke(alice, ghost)).rejects.toThrow(/only a member can be poked/)
    await expect(poke(alice, null)).rejects.toThrow(/cannot poke yourself/)
    expect(await sent('poke')).toEqual([])
  })

  it('uses up the poke but delivers nothing to someone who turned Nudges off', async () => {
    await db.query(
      'insert into public.notification_preferences (user_id, nudges) values ($1, false)',
      [bob],
    )
    await poke(alice, bob)
    expect(await sent('poke')).toEqual([])
    await expect(poke(alice, bob)).rejects.toThrow(/already poked/)
  })

  it('keeps the pokes table out of reach of every client', async () => {
    await poke(alice, bob)
    await expect(rowsAs(db, alice, 'select * from public.pokes')).rejects.toThrow(
      /permission denied/,
    )
    await expect(
      asUser(db, alice, 'insert into public.pokes (poker_id, target_id) values ($1, $2)', [
        alice,
        cara,
      ]),
    ).rejects.toThrow(/permission denied/)
  })
})

describe('poke_targets', () => {
  it('lists the other members with who has checked in and who the caller poked today', async () => {
    await db.query(
      `update public.memberships set joined_at = case user_id when $1 then '2026-12-01T00:00:00Z'::timestamptz else '2026-12-02T00:00:00Z'::timestamptz end`,
      [bob],
    )
    await db.query('insert into public.daily_checkins (user_id, workout) values ($1, true)', [cara])
    await asUser(db, alice, 'select public.poke($1)', [bob])
    const rows = await rowsAs(db, alice, 'select * from public.poke_targets()')
    expect(
      rows.map(({ id, display_name, checked_in_today, poked_today }) => ({
        id,
        display_name,
        checked_in_today,
        poked_today,
      })),
    ).toEqual([
      { id: bob, display_name: 'Bob', checked_in_today: false, poked_today: true },
      { id: cara, display_name: 'Cara', checked_in_today: true, poked_today: false },
    ])
    expect(Object.keys(rows[0]).sort()).toEqual(
      ['checked_in_today', 'display_name', 'id', 'poked_today'].sort(),
    )
  })

  it('is for members only', async () => {
    await expect(rowsAs(db, ghost, 'select * from public.poke_targets()')).rejects.toThrow(
      /only a member/,
    )
    await expect(rowsAs(db, outsider, 'select * from public.poke_targets()')).rejects.toThrow(
      /only a member/,
    )
    await expect(asAnon(db, 'select * from public.poke_targets()')).rejects.toThrow(
      /permission denied/,
    )
  })
})
