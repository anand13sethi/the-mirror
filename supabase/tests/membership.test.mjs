// @vitest-environment node
// Tests for the membership proposals and votes migration (20261215150000_membership_votes.sql),
// run against PGlite with the same harness as rls.test.mjs. No Docker and no network.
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
const NOT_MEMBER = /only a member can/
const NOT_WAITING = /not waiting for approval/
const DUPLICATE = /already has an open proposal/
const DECIDED = /already decided/

let db
let alice // member
let bob // member
let cara // member
let dana // waiting
let eli // waiting
let ghost // admin

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

async function setup(memberCount) {
  await resetData(db)
  const people = await Promise.all(
    [
      ['Alice', 'alice.fake@example.test'],
      ['Bob', 'bob.fake@example.test'],
      ['Cara', 'cara.fake@example.test'],
    ].map(([name, email]) => createUser(db, { name, email })),
  )
  ;[alice, bob, cara] = people
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  eli = await createUser(db, { name: 'Eli', email: 'eli.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  for (const id of people.slice(0, memberCount)) await makeMember(db, id)
  await makeAdmin(db, ghost)
}

const propose = async (user, candidate) =>
  (await rowsAs(db, user, 'select public.propose_member($1) as id', [candidate]))[0].id
const vote = async (user, proposal, yes) =>
  (await rowsAs(db, user, 'select public.vote_on_proposal($1, $2) as s', [proposal, yes]))[0].s
const isMember = async (id) =>
  (await db.query('select 1 from public.memberships where user_id = $1', [id])).rows.length === 1
const statusOf = async (proposal) =>
  (await db.query('select status from public.membership_proposals where id = $1', [proposal]))
    .rows[0].status

describe('with three members', () => {
  beforeEach(() => setup(3))

  describe('who can see and call what', () => {
    it('hides proposals and votes from a signed-in non-member, who cannot call the functions', async () => {
      const proposal = await propose(alice, dana)
      await vote(alice, proposal, true)
      expect(await rowsAs(db, dana, 'select * from public.membership_proposals')).toEqual([])
      await expect(asUser(db, dana, 'select * from public.proposal_votes')).rejects.toThrow(DENIED)
      await expect(asUser(db, dana, 'select public.waiting_accounts()')).rejects.toThrow(
        /only members and admins/,
      )
      await expect(asUser(db, dana, 'select public.membership_proposal_list()')).rejects.toThrow(
        /only members and admins/,
      )
      await expect(asUser(db, dana, 'select public.propose_member($1)', [eli])).rejects.toThrow(
        NOT_MEMBER,
      )
      await expect(
        asUser(db, dana, 'select public.vote_on_proposal($1, true)', [proposal]),
      ).rejects.toThrow(NOT_MEMBER)
    })

    it('lets members and the admin read proposals, but keeps individual votes secret', async () => {
      const proposal = await propose(alice, dana)
      await vote(bob, proposal, true)
      for (const user of [alice, bob, ghost]) {
        expect(await rowsAs(db, user, 'select id from public.membership_proposals')).toHaveLength(1)
        // No client can read who voted how, not even the voter or the admin.
        await expect(asUser(db, user, 'select * from public.proposal_votes')).rejects.toThrow(
          DENIED,
        )
        await expect(
          asUser(db, user, 'select voter_id from public.proposal_votes'),
        ).rejects.toThrow(DENIED)
      }
      // The function still reports the counts and only the caller's own vote.
      const asBob = await rowsAs(
        db,
        bob,
        'select yes_count, no_count, my_vote from public.membership_proposal_list()',
      )
      expect(asBob).toEqual([{ yes_count: 1, no_count: 0, my_vote: true }])
      const asAlice = await rowsAs(
        db,
        alice,
        'select yes_count, no_count, my_vote from public.membership_proposal_list()',
      )
      expect(asAlice).toEqual([{ yes_count: 1, no_count: 0, my_vote: null }])
      const asGhost = await rowsAs(
        db,
        ghost,
        'select yes_count, no_count, my_vote from public.membership_proposal_list()',
      )
      expect(asGhost).toEqual([{ yes_count: 1, no_count: 0, my_vote: null }])
    })

    it('has row level security on both tables and no policy on proposal_votes', async () => {
      const { rows } = await db.query(`
        select c.relname, c.relrowsecurity,
          (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relname in ('membership_proposals', 'proposal_votes')
        order by c.relname`)
      expect(rows).toEqual([
        { relname: 'membership_proposals', relrowsecurity: true, policies: 1 },
        { relname: 'proposal_votes', relrowsecurity: true, policies: 0 },
      ])
    })

    it('gives visitors without a session nothing', async () => {
      await expect(asAnon(db, 'select * from public.membership_proposals')).rejects.toThrow(DENIED)
      await expect(asAnon(db, 'select * from public.proposal_votes')).rejects.toThrow(DENIED)
      for (const call of [
        'select public.waiting_accounts()',
        'select public.membership_proposal_list()',
        'select public.propose_member(gen_random_uuid())',
        'select public.vote_on_proposal(gen_random_uuid(), true)',
      ]) {
        await expect(asAnon(db, call)).rejects.toThrow(DENIED)
      }
    })

    it('does not let any client write the tables directly', async () => {
      const proposal = await propose(alice, dana)
      for (const user of [alice, ghost, dana]) {
        await expect(
          asUser(
            db,
            user,
            'insert into public.membership_proposals (candidate_id, proposed_by) values ($1, $2)',
            [eli, user],
          ),
        ).rejects.toThrow(DENIED)
        await expect(
          asUser(
            db,
            user,
            'insert into public.proposal_votes (proposal_id, voter_id, vote) values ($1, $2, true)',
            [proposal, user],
          ),
        ).rejects.toThrow(DENIED)
        await expect(
          asUser(db, user, `update public.membership_proposals set status = 'approved'`),
        ).rejects.toThrow(DENIED)
        await expect(
          asUser(db, user, 'update public.proposal_votes set vote = true'),
        ).rejects.toThrow(DENIED)
        await expect(asUser(db, user, 'delete from public.membership_proposals')).rejects.toThrow(
          DENIED,
        )
        await expect(asUser(db, user, 'delete from public.proposal_votes')).rejects.toThrow(DENIED)
      }
    })

    it('keeps the new functions away from visitors and the trigger function away from everyone', async () => {
      const { rows } = await db.query(`
        select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`)
      expect(rows.map((r) => r.proname)).toEqual(['keep_alive'])
      await expect(
        asUser(db, alice, 'select public.close_proposals_on_admission()'),
      ).rejects.toThrow(DENIED)
    })
  })

  describe('waiting accounts', () => {
    it('lists accounts with no membership that are not admins, with a pending flag', async () => {
      await propose(alice, dana)
      for (const user of [alice, ghost]) {
        const rows = await rowsAs(
          db,
          user,
          'select display_name, has_pending_proposal from public.waiting_accounts() order by display_name',
        )
        expect(rows).toEqual([
          { display_name: 'Dana', has_pending_proposal: true },
          { display_name: 'Eli', has_pending_proposal: false },
        ])
      }
    })
  })

  describe('proposing', () => {
    it('lets a member propose a waiting account, recording who proposed', async () => {
      const proposal = await propose(alice, dana)
      const { rows } = await db.query(
        'select candidate_id, proposed_by, status, decided_at from public.membership_proposals where id = $1',
        [proposal],
      )
      expect(rows).toEqual([
        { candidate_id: dana, proposed_by: alice, status: 'pending', decided_at: null },
      ])
    })

    it('rejects a member, an admin, a stranger, or nothing as the candidate', async () => {
      for (const candidate of [bob, alice, ghost, '00000000-0000-4000-8000-000000000000']) {
        await expect(propose(alice, candidate)).rejects.toThrow(NOT_WAITING)
      }
      await expect(asUser(db, alice, 'select public.propose_member(null)')).rejects.toThrow(
        NOT_WAITING,
      )
    })

    it('rejects a second pending proposal for the same person, by anyone', async () => {
      await propose(alice, dana)
      await expect(propose(alice, dana)).rejects.toThrow(DUPLICATE)
      await expect(propose(bob, dana)).rejects.toThrow(DUPLICATE)
      // The index backs this up even for a writer that skips the function.
      await expect(
        db.query('insert into public.membership_proposals (candidate_id) values ($1)', [dana]),
      ).rejects.toThrow(/duplicate key value/)
    })

    it('allows a new proposal after the earlier one was rejected', async () => {
      const first = await propose(alice, dana)
      await vote(alice, first, false)
      await vote(bob, first, false)
      expect(await statusOf(first)).toBe('rejected')
      await propose(bob, dana)
    })

    it('does not let the admin propose', async () => {
      await expect(propose(ghost, dana)).rejects.toThrow(NOT_MEMBER)
    })
  })

  describe('voting and the decision rule', () => {
    it('does not decide on one yes out of three, and approves on two', async () => {
      const proposal = await propose(alice, dana)
      expect(await vote(alice, proposal, true)).toBe('pending')
      expect(await isMember(dana)).toBe(false)
      expect(await vote(bob, proposal, true)).toBe('approved')
      expect(await isMember(dana)).toBe(true)
      expect(await statusOf(proposal)).toBe('approved')
      const [membership] = (
        await db.query('select admitted_by from public.memberships where user_id = $1', [dana])
      ).rows
      expect(membership.admitted_by).toBe(alice) // the proposer
      const { rows } = await db.query(
        'select decided_at is not null as decided from public.membership_proposals where id = $1',
        [proposal],
      )
      expect(rows[0].decided).toBe(true)
    })

    it('rejects when no * 2 >= members, and not before', async () => {
      const proposal = await propose(alice, dana)
      expect(await vote(alice, proposal, false)).toBe('pending') // 2 >= 3 is false
      expect(await vote(bob, proposal, false)).toBe('rejected') // 4 >= 3
      expect(await isMember(dana)).toBe(false)
      expect(await statusOf(proposal)).toBe('rejected')
    })

    it('lets a vote change while pending, and counts only the latest vote', async () => {
      const proposal = await propose(alice, dana)
      await vote(alice, proposal, false)
      await vote(alice, proposal, true)
      const [row] = await rowsAs(
        db,
        alice,
        'select yes_count, no_count, my_vote from public.membership_proposal_list()',
      )
      expect(row).toEqual({ yes_count: 1, no_count: 0, my_vote: true })
      expect(
        (await db.query('select count(*)::int as n from public.proposal_votes')).rows[0].n,
      ).toBe(1)
    })

    it('does not let a vote change or a new vote after the decision, so nobody is admitted twice', async () => {
      const proposal = await propose(alice, dana)
      await vote(alice, proposal, true)
      await vote(bob, proposal, true)
      await expect(vote(cara, proposal, true)).rejects.toThrow(DECIDED)
      await expect(vote(alice, proposal, false)).rejects.toThrow(DECIDED)
      expect(await statusOf(proposal)).toBe('approved')
      expect(
        (
          await db.query('select count(*)::int as n from public.memberships where user_id = $1', [
            dana,
          ])
        ).rows[0].n,
      ).toBe(1)
    })

    it('rejects the proposal, without error or membership, when the candidate became an admin', async () => {
      const proposal = await propose(alice, dana)
      await makeAdmin(db, dana) // the owner makes the waiting candidate an admin while it is open
      expect(await vote(alice, proposal, true)).toBe('rejected')
      expect(await statusOf(proposal)).toBe('rejected')
      expect(await isMember(dana)).toBe(false)
      const { rows } = await db.query(
        'select decided_at is not null as decided from public.membership_proposals where id = $1',
        [proposal],
      )
      expect(rows[0].decided).toBe(true)
      expect((await db.query('select 1 from public.proposal_votes')).rows).toHaveLength(0)
      // It is decided now, so a further vote gets the usual error.
      await expect(vote(bob, proposal, true)).rejects.toThrow(DECIDED)
    })

    it('fails for an unknown proposal and for a missing vote', async () => {
      await expect(
        asUser(db, alice, 'select public.vote_on_proposal(gen_random_uuid(), true)'),
      ).rejects.toThrow(/not found/)
      const proposal = await propose(alice, dana)
      await expect(
        asUser(db, alice, 'select public.vote_on_proposal($1, null)', [proposal]),
      ).rejects.toThrow(/vote is required/)
    })

    it('does not let the admin vote, or a non-member', async () => {
      const proposal = await propose(alice, dana)
      await expect(vote(ghost, proposal, true)).rejects.toThrow(NOT_MEMBER)
      await expect(vote(dana, proposal, true)).rejects.toThrow(NOT_MEMBER)
      expect((await db.query('select 1 from public.proposal_votes')).rows).toHaveLength(0)
    })

    it('counts only the votes of people who are still members', async () => {
      const proposal = await propose(alice, dana)
      await vote(alice, proposal, true) // 1 of 3
      await db.query('delete from public.memberships where user_id = $1', [alice]) // now 2 members
      const [row] = await rowsAs(
        db,
        bob,
        'select yes_count, no_count from public.membership_proposal_list()',
      )
      expect(row).toEqual({ yes_count: 0, no_count: 0 })
      expect(await vote(bob, proposal, true)).toBe('pending') // 1 yes of 2 is not more than half
      expect(await vote(cara, proposal, true)).toBe('approved')
    })
  })

  describe('the admin', () => {
    it('can admit and remove directly, and admitting closes an open proposal', async () => {
      const proposal = await propose(alice, dana)
      await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
      expect(await isMember(dana)).toBe(true)
      expect(await statusOf(proposal)).toBe('approved')
      const [listed] = await rowsAs(
        db,
        alice,
        'select admitted_directly from public.membership_proposal_list()',
      )
      expect(listed.admitted_directly).toBe(true)
      await asUser(db, ghost, 'select public.admin_remove_member($1)', [dana])
      expect(await isMember(dana)).toBe(false)
      // The closed proposal no longer blocks a new one.
      await propose(alice, dana)
    })

    it('cannot propose or vote, and a member cannot admit or remove', async () => {
      await expect(propose(ghost, dana)).rejects.toThrow(NOT_MEMBER)
      await expect(
        asUser(db, alice, 'select public.admin_admit_member($1)', [dana]),
      ).rejects.toThrow(/only an admin/)
    })
  })

  describe('the proposal list', () => {
    it('shows names, counts and my vote, never an email, with pending proposals first', async () => {
      const done = await propose(alice, eli)
      await vote(alice, done, true)
      await vote(bob, done, true)
      const open = await propose(bob, dana)
      await vote(cara, open, false)

      const rows = await rowsAs(db, cara, 'select * from public.membership_proposal_list()')
      expect(rows.map((r) => [r.candidate_name, r.proposer_name, r.status])).toEqual([
        ['Dana', 'Bob', 'pending'],
        ['Eli', 'Alice', 'approved'],
      ])
      expect(rows[0]).toMatchObject({ yes_count: 0, no_count: 1, my_vote: false, decided_at: null })
      expect(rows[1]).toMatchObject({ yes_count: 2, no_count: 0, my_vote: null })
      expect(rows[1].decided_at).toBeInstanceOf(Date)
      // Admitted by the vote, not directly.
      expect(rows.map((r) => r.admitted_directly)).toEqual([false, false])

      const forAdmin = await rowsAs(
        db,
        ghost,
        'select my_vote from public.membership_proposal_list()',
      )
      expect(forAdmin.map((r) => r.my_vote)).toEqual([null, null])
    })

    it('shows the 10 most recent decided proposals', async () => {
      // Seed as the database owner: 12 rejected proposals from 12 throwaway waiting accounts.
      for (let i = 0; i < 12; i += 1) {
        const id = await createUser(db, { name: `Waiting ${i}` })
        await db.query(
          `insert into public.membership_proposals (candidate_id, proposed_by, status, decided_at, created_at)
           values ($1, $2, 'rejected', now() - ($3 || ' minutes')::interval, now() - ($3 || ' minutes')::interval)`,
          [id, alice, String(i)],
        )
      }
      const rows = await rowsAs(
        db,
        alice,
        'select candidate_name from public.membership_proposal_list()',
      )
      expect(rows).toHaveLength(10)
      expect(rows[0].candidate_name).toBe('Waiting 0') // newest first
    })
  })

  describe('privacy', () => {
    it('returns no email from any function or table read', async () => {
      const proposal = await propose(alice, dana)
      await vote(bob, proposal, true)
      const everything = []
      for (const user of [alice, ghost]) {
        everything.push(
          await rowsAs(db, user, 'select * from public.waiting_accounts()'),
          await rowsAs(db, user, 'select * from public.membership_proposal_list()'),
          await rowsAs(db, user, 'select * from public.membership_proposals'),
        )
      }
      const text = JSON.stringify(everything)
      expect(text).not.toMatch(/@|\.fake|example\.test/)
      const { rows } = await db.query(`
        select table_name, column_name from information_schema.columns
        where table_schema = 'public' and column_name ilike '%mail%'`)
      expect(rows).toEqual([])
    })
  })
})

describe('with one member', () => {
  beforeEach(() => setup(1))

  it('admits on that member’s single yes (1 * 2 > 1)', async () => {
    const proposal = await propose(alice, dana)
    expect(await vote(alice, proposal, true)).toBe('approved')
    expect(await isMember(dana)).toBe(true)
  })

  it('rejects on that member’s single no (1 * 2 >= 1)', async () => {
    const proposal = await propose(alice, dana)
    expect(await vote(alice, proposal, false)).toBe('rejected')
    expect(await isMember(dana)).toBe(false)
  })
})

describe('with two members', () => {
  beforeEach(() => setup(2))

  it('needs both to say yes', async () => {
    const proposal = await propose(alice, dana)
    expect(await vote(alice, proposal, true)).toBe('pending') // 1 * 2 > 2 is false
    expect(await vote(bob, proposal, true)).toBe('approved')
  })

  it('rejects on a single no, because yes can no longer win (1 * 2 >= 2)', async () => {
    const proposal = await propose(alice, dana)
    expect(await vote(bob, proposal, false)).toBe('rejected')
  })
})
