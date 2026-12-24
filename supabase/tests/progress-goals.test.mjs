// @vitest-environment node
// Tests for the personal goals migration (20261226140000_progress_goals.sql): one goal per member,
// habit goals visible to the circle and the Ghost, a weight goal visible only to its owner. Run
// against PGlite with the same harness as the other database tests. All names are fake.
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
const RLS = /row-level security/
const CHECK = /violates check constraint/
const DUPLICATE = /duplicate key/

let db
let alice
let bob
let dana // signed in, not a member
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
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeAdmin(db, ghost)
})

const END = `(public.ist_today() + 30)`

/** Sets a goal as the user, the way the app does. */
const setGoal = (user, kind, target, owner = user) =>
  asUser(
    db,
    user,
    `insert into public.member_goals (user_id, kind, target, ends_on)
     values ($1, $2, $3, ${END})`,
    [owner, kind, target],
  )

const goalsSeenBy = (user) =>
  rowsAs(
    db,
    user,
    'select user_id, kind, target::float as target from public.member_goals order by kind',
  )

describe('who can set a goal', () => {
  it('lets a member set one goal for themselves', async () => {
    await setGoal(alice, 'workout_days', 5)
    expect(await goalsSeenBy(alice)).toEqual([{ user_id: alice, kind: 'workout_days', target: 5 }])
  })

  it('starts the goal today and fills in the dates itself', async () => {
    await setGoal(alice, 'step_days', 4)
    const [row] = await rowsAs(
      db,
      alice,
      `select starts_on = public.ist_today() as starts_today, ends_on - starts_on as days
       from public.member_goals`,
    )
    expect(row).toEqual({ starts_today: true, days: 30 })
  })

  it('allows only one goal per member', async () => {
    await setGoal(alice, 'workout_days', 5)
    await expect(setGoal(alice, 'sleep_nights', 6)).rejects.toThrow(DUPLICATE)
  })

  it('refuses a goal for somebody else', async () => {
    await expect(setGoal(alice, 'workout_days', 5, bob)).rejects.toThrow(RLS)
  })

  it('refuses a signed-in non-member, the Ghost and a visitor', async () => {
    await expect(setGoal(dana, 'workout_days', 5)).rejects.toThrow(RLS)
    await expect(setGoal(ghost, 'workout_days', 5)).rejects.toThrow(RLS)
    await expect(
      asAnon(
        db,
        `insert into public.member_goals (user_id, kind, target, ends_on) values ($1, 'workout_days', 5, '2099-01-01')`,
        [alice],
      ),
    ).rejects.toThrow(DENIED)
  })

  it('refuses an unknown kind, a habit target outside 1 to 7 or with a fraction, and a weight outside 20 to 400', async () => {
    await expect(setGoal(alice, 'push_ups', 5)).rejects.toThrow(CHECK)
    await expect(setGoal(alice, 'workout_days', 0)).rejects.toThrow(CHECK)
    await expect(setGoal(alice, 'workout_days', 8)).rejects.toThrow(CHECK)
    await expect(setGoal(alice, 'sleep_nights', 4.5)).rejects.toThrow(CHECK)
    await expect(setGoal(alice, 'weight_kg', 5)).rejects.toThrow(CHECK)
    await expect(setGoal(alice, 'weight_kg', 500)).rejects.toThrow(CHECK)
    await setGoal(alice, 'weight_kg', 72.5)
  })

  it('refuses an end date in the past or more than a year after the start', async () => {
    await expect(
      asUser(
        db,
        alice,
        `insert into public.member_goals (user_id, kind, target, ends_on)
         values ($1, 'workout_days', 3, public.ist_today() - 1)`,
        [alice],
      ),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.member_goals (user_id, kind, target, ends_on)
         values ($1, 'workout_days', 3, public.ist_today() + 400)`,
        [alice],
      ),
    ).rejects.toThrow(CHECK)
  })

  it('does not let the client choose the start date or the timestamps', async () => {
    await expect(
      asUser(
        db,
        alice,
        `insert into public.member_goals (user_id, kind, target, starts_on, ends_on)
         values ($1, 'workout_days', 3, '2020-01-01', ${END})`,
        [alice],
      ),
    ).rejects.toThrow(DENIED)
  })
})

describe('who can see a goal', () => {
  it('shows a habit goal to the other members and to the Ghost', async () => {
    await setGoal(alice, 'workout_days', 5)
    expect(await goalsSeenBy(bob)).toEqual([{ user_id: alice, kind: 'workout_days', target: 5 }])
    expect(await goalsSeenBy(ghost)).toEqual([{ user_id: alice, kind: 'workout_days', target: 5 }])
  })

  it('shows a weight goal to its owner only: not another member, not the Ghost, not a non-member', async () => {
    await setGoal(alice, 'weight_kg', 70)
    expect(await goalsSeenBy(alice)).toEqual([{ user_id: alice, kind: 'weight_kg', target: 70 }])
    expect(await goalsSeenBy(bob)).toEqual([])
    expect(await goalsSeenBy(ghost)).toEqual([])
    expect(await goalsSeenBy(dana)).toEqual([])
  })

  it('shows a signed-in non-member nothing, and a visitor cannot read the table', async () => {
    await setGoal(alice, 'sleep_nights', 6)
    expect(await goalsSeenBy(dana)).toEqual([])
    await expect(asAnon(db, 'select * from public.member_goals')).rejects.toThrow(DENIED)
  })

  it('hides a goal from the circle as soon as its owner turns it into a weight goal', async () => {
    await setGoal(alice, 'workout_days', 5)
    await asUser(db, alice, `update public.member_goals set kind = 'weight_kg', target = 70`)
    expect(await goalsSeenBy(bob)).toEqual([])
  })

  it('never exposes a display name or email through the table', async () => {
    const { rows } = await db.query(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'member_goals' order by column_name`,
    )
    expect(rows.map((row) => row.column_name)).toEqual([
      'created_at',
      'ends_on',
      'kind',
      'starts_on',
      'target',
      'updated_at',
      'user_id',
    ])
  })
})

describe('changing and removing a goal', () => {
  it('lets the owner change it, which starts it again today', async () => {
    await setGoal(alice, 'workout_days', 5)
    // Backdate the start as the table's owner, bypassing the trigger that a client cannot.
    await db.exec('alter table public.member_goals disable trigger member_goals_restart_trigger')
    await db.query(
      `update public.member_goals set starts_on = '2026-01-01', ends_on = '2026-02-01'`,
    )
    await db.exec('alter table public.member_goals enable trigger member_goals_restart_trigger')
    await asUser(
      db,
      alice,
      `update public.member_goals set target = 4, ends_on = ${END} where user_id = $1`,
      [alice],
    )
    const [row] = await rowsAs(
      db,
      alice,
      'select target::float as target, starts_on = public.ist_today() as starts_today from public.member_goals',
    )
    expect(row).toEqual({ target: 4, starts_today: true })
  })

  it('does not let anyone move a goal to another person or change its start directly', async () => {
    await setGoal(alice, 'workout_days', 5)
    await expect(
      asUser(db, alice, `update public.member_goals set user_id = $1`, [bob]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, alice, `update public.member_goals set starts_on = '2020-01-01'`),
    ).rejects.toThrow(DENIED)
  })

  it("does not let another member change or delete someone's goal", async () => {
    await setGoal(alice, 'workout_days', 5)
    expect((await asUser(db, bob, `update public.member_goals set target = 1`)).affectedRows).toBe(
      0,
    )
    expect((await asUser(db, bob, 'delete from public.member_goals')).affectedRows).toBe(0)
    expect((await asUser(db, ghost, 'delete from public.member_goals')).affectedRows).toBe(0)
    expect(await goalsSeenBy(alice)).toHaveLength(1)
  })

  it('lets the owner delete their goal and set a new one', async () => {
    await setGoal(alice, 'workout_days', 5)
    expect((await asUser(db, alice, 'delete from public.member_goals')).affectedRows).toBe(1)
    await setGoal(alice, 'sleep_nights', 6)
    expect(await goalsSeenBy(alice)).toEqual([{ user_id: alice, kind: 'sleep_nights', target: 6 }])
  })

  it('removes the goal with the account', async () => {
    await setGoal(alice, 'workout_days', 5)
    await db.query('delete from auth.users where id = $1', [alice])
    const { rows } = await db.query('select count(*)::int as n from public.member_goals')
    expect(rows[0].n).toBe(0)
  })
})
