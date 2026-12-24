// @vitest-environment node
// Tests for the access and security migrations: the confirmed-email waiting list
// (20261226010100_confirmed_waiting_list.sql), the strict photo path (20261226010300_strict_photo_path.sql)
// and the votes-needed column (20261226010400_proposal_votes_needed.sql). Body metrics being private to
// their owner is in rls.test.mjs. Run against PGlite with the same harness as rls.test.mjs. All names and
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
const NOT_WAITING = /not waiting for approval/
const CHECK = /violates check constraint/
const RLS = /row-level security/

let db
let alice // member
let bob // member
let cara // member
let dana // waiting, email confirmed
let eli // signed up, email not confirmed
let ghost // admin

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
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  eli = await createUser(db, { name: 'Eli', email: 'eli.fake@example.test', confirmed: false })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  for (const id of [alice, bob, cara]) await makeMember(db, id)
  await makeAdmin(db, ghost)
})

const waitingNames = async (user) =>
  (await rowsAs(db, user, 'select display_name from public.waiting_accounts()')).map(
    (row) => row.display_name,
  )

describe('the waiting list needs a confirmed email', () => {
  it('lists a confirmed account and leaves out one that has not confirmed', async () => {
    expect(await waitingNames(alice)).toEqual(['Dana'])
    expect(await waitingNames(ghost)).toEqual(['Dana'])
  })

  it('lists the account once its email is confirmed', async () => {
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [eli])
    expect((await waitingNames(alice)).sort()).toEqual(['Dana', 'Eli'])
  })

  it('has one rule that the listing, proposing and admitting all follow', async () => {
    const { rows } = await db.query('select * from public.waiting_account_ids()')
    expect(rows.map((row) => row.waiting_account_ids)).toEqual([dana])
  })

  it('leaves members, the Ghost and unconfirmed accounts out of the rule', async () => {
    await db.query('update auth.users set email_confirmed_at = null where id = $1', [dana])
    const { rows } = await db.query('select * from public.waiting_account_ids()')
    expect(rows).toEqual([])
  })

  it('cannot be asked by a client, who sees only the names the functions return', async () => {
    await expect(asUser(db, alice, 'select * from public.waiting_account_ids()')).rejects.toThrow(
      DENIED,
    )
    await expect(asAnon(db, 'select * from public.waiting_account_ids()')).rejects.toThrow(DENIED)
    await expect(asUser(db, alice, 'select email from auth.users')).rejects.toThrow(DENIED)
  })

  it('returns no email from the listing', async () => {
    const rows = await rowsAs(db, alice, 'select * from public.waiting_accounts()')
    expect(Object.keys(rows[0]).sort()).toEqual([
      'created_at',
      'display_name',
      'has_pending_proposal',
      'id',
    ])
    expect(JSON.stringify(rows)).not.toContain('example.test')
  })

  it('refuses a proposal for an account that has not confirmed its email', async () => {
    await expect(asUser(db, alice, 'select public.propose_member($1)', [eli])).rejects.toThrow(
      NOT_WAITING,
    )
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [eli])
    await expect(
      asUser(db, alice, 'select public.propose_member($1)', [eli]),
    ).resolves.toBeDefined()
  })

  it('refuses the Ghost admitting an account that has not confirmed its email', async () => {
    await expect(asUser(db, ghost, 'select public.admin_admit_member($1)', [eli])).rejects.toThrow(
      NOT_WAITING,
    )
    expect(
      (await db.query('select 1 from public.memberships where user_id = $1', [eli])).rows,
    ).toEqual([])
  })

  it('refuses admitting an id that belongs to no account', async () => {
    await expect(
      asUser(db, ghost, 'select public.admin_admit_member(gen_random_uuid())'),
    ).rejects.toThrow(NOT_WAITING)
  })

  it('still admits a confirmed account, harmlessly twice, and never the Ghost', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    expect(
      (await db.query('select 1 from public.memberships where user_id = $1', [dana])).rows,
    ).toHaveLength(1)
    await expect(
      asUser(db, ghost, 'select public.admin_admit_member($1)', [ghost]),
    ).rejects.toThrow(/admin cannot be a member/)
  })

  it('admits a confirmed account through a vote', async () => {
    const proposal = (await rowsAs(db, alice, 'select public.propose_member($1) as id', [dana]))[0]
      .id
    await asUser(db, alice, 'select public.vote_on_proposal($1, true)', [proposal])
    await asUser(db, bob, 'select public.vote_on_proposal($1, true)', [proposal])
    expect(
      (await db.query('select 1 from public.memberships where user_id = $1', [dana])).rows,
    ).toHaveLength(1)
  })
})

describe('the votes a proposal needs', () => {
  const needed = async (user) =>
    (await rowsAs(db, user, 'select yes_needed from public.membership_proposal_list()')).map(
      (row) => row.yes_needed,
    )

  it('is more than half of the current members', async () => {
    await asUser(db, alice, 'select public.propose_member($1)', [dana])
    expect(await needed(alice)).toEqual([2]) // 3 members
    await makeMember(db, eli)
    expect(await needed(bob)).toEqual([3]) // 4 members
  })

  it('matches what actually admits the person', async () => {
    const proposal = (await rowsAs(db, alice, 'select public.propose_member($1) as id', [dana]))[0]
      .id
    const [{ yes_needed: yesNeeded }] = await rowsAs(
      db,
      alice,
      'select yes_needed from public.membership_proposal_list()',
    )
    for (const [index, voter] of [alice, bob, cara].slice(0, yesNeeded).entries()) {
      const [{ status }] = await rowsAs(
        db,
        voter,
        'select public.vote_on_proposal($1, true) as status',
        [proposal],
      )
      expect(status).toBe(index + 1 < yesNeeded ? 'pending' : 'approved')
    }
  })

  it('stays callable by members and the Ghost only', async () => {
    await expect(
      asUser(db, dana, 'select * from public.membership_proposal_list()'),
    ).rejects.toThrow(/only members and admins/)
    await expect(asAnon(db, 'select * from public.membership_proposal_list()')).rejects.toThrow(
      DENIED,
    )
    await expect(
      asUser(db, ghost, 'select * from public.membership_proposal_list()'),
    ).resolves.toBeDefined()
  })
})

describe('the photo path', () => {
  const isPath = async (path, owner) =>
    (await db.query('select public.is_photo_path($1, $2) as ok', [path, owner])).rows[0].ok

  it('accepts exactly <owner>/<uuid>.<webp|jpg|png>', async () => {
    for (const extension of ['webp', 'jpg', 'png']) {
      expect(await isPath(photoPath(alice, extension), alice)).toBe(true)
    }
  })

  it.each([
    ['another owner', () => photoPath(bob)],
    ['a nested folder', () => `${alice}/nested/${crypto.randomUUID()}.jpg`],
    ['a parent segment', () => `${alice}/../${bob}/${crypto.randomUUID()}.jpg`],
    ['a leading folder', () => `x/${photoPath(alice)}`],
    ['a plain file name', () => `${alice}/photo.jpg`],
    ['an upper-case uuid', () => `${alice}/${crypto.randomUUID().toUpperCase()}.jpg`],
    ['an unknown extension', () => `${alice}/${crypto.randomUUID()}.gif`],
    ['a second extension', () => `${alice}/${crypto.randomUUID()}.jpg.exe`],
    ['no extension', () => `${alice}/${crypto.randomUUID()}`],
    ['trailing text', () => `${photoPath(alice)}\n`],
    ['a missing owner', () => `/${crypto.randomUUID()}.jpg`],
  ])('refuses %s', async (_label, make) => {
    expect(await isPath(make(), alice)).toBe(false)
  })

  it('refuses a null path', async () => {
    expect(await isPath(null, alice)).toBe(null)
  })

  it('is checked on every new post, and the constraint is not validated against old rows', async () => {
    const insert = (path) =>
      asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, showing_off_category, photo_path)
         values ($1, 'showing_off', 'hair', $2) returning id`,
        [alice, path],
      )
    await expect(insert(photoPath(alice))).resolves.toBeDefined()
    await expect(insert(`${alice}/photo.jpg`)).rejects.toThrow(CHECK)
    await expect(insert(`${alice}/nested/${crypto.randomUUID()}.jpg`)).rejects.toThrow(CHECK)
    const { rows } = await db.query(
      `select convalidated from pg_constraint where conname = 'posts_photo_path_check'`,
    )
    expect(rows).toEqual([{ convalidated: false }])
  })

  it('is checked by the storage upload policy too', async () => {
    const upload = (user, name) =>
      asUser(
        db,
        user,
        `insert into storage.objects (bucket_id, name, owner) values ('post-photos', $1, $2)`,
        [name, user],
      )
    await expect(upload(alice, photoPath(alice, 'webp'))).resolves.toBeDefined()
    await expect(upload(alice, `${alice}/photo.jpg`)).rejects.toThrow(RLS)
    await expect(upload(alice, `${alice}/nested/${crypto.randomUUID()}.jpg`)).rejects.toThrow(RLS)
    await expect(upload(alice, `${alice}/../${bob}/${crypto.randomUUID()}.jpg`)).rejects.toThrow(
      RLS,
    )
    await expect(upload(alice, photoPath(bob))).rejects.toThrow(RLS)
  })

  it('can be used by the roles that insert, and by no visitor', async () => {
    await expect(asAnon(db, 'select public.is_photo_path($1, $2)', ['x', alice])).rejects.toThrow(
      DENIED,
    )
    await expect(
      asUser(db, alice, 'select public.is_photo_path($1, $2)', [photoPath(alice), alice]),
    ).resolves.toBeDefined()
  })
})
