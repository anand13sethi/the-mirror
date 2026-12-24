// @vitest-environment node
// Tests for polls (20261226123000_polls.sql, D-58): who can make one, vote, read the votes, and what
// the post kind rules refuse. Run against PGlite like the other database tests. All names are fake.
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
const CHECK = /violates check constraint/
const RLS = /row-level security/

let db
let alice // member, makes the polls
let bob // member
let dana // signed in, not a member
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
  dana = await createUser(db, { name: 'Dana', email: 'dana.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeAdmin(db, ghost)
})

async function poll(user, question = 'Gym or run?', options = ['Gym', 'Run']) {
  const { rows } = await asUser(db, user, 'select public.create_poll($1, $2::text[]) as id', [
    question,
    options,
  ])
  return rows[0].id
}

const optionsOf = (user, id) =>
  rowsAs(
    db,
    user,
    'select id, label, sort_order from public.poll_options where post_id = $1 order by sort_order',
    [id],
  )

const vote = (user, option) => asUser(db, user, 'select public.vote_in_poll($1)', [option])

const votesOf = (user, id) =>
  rowsAs(
    db,
    user,
    `select p.display_name, o.label from public.poll_votes v
       join public.poll_options o on o.id = v.option_id
       join public.profiles p on p.id = v.user_id
      where v.post_id = $1 order by p.display_name`,
    [id],
  )

describe('making a poll', () => {
  it('makes the post and its options together, in order, as the caller', async () => {
    const id = await poll(alice, '  Gym or run?  ', ['  Gym ', 'Run', 'Swim'])
    const { rows } = await db.query(
      'select author_id, kind, body from public.posts where id = $1',
      [id],
    )
    expect(rows).toEqual([{ author_id: alice, kind: 'poll', body: 'Gym or run?' }])
    expect((await optionsOf(bob, id)).map((o) => [o.sort_order, o.label])).toEqual([
      [1, 'Gym'],
      [2, 'Run'],
      [3, 'Swim'],
    ])
  })

  it('needs two to four options', async () => {
    await expect(poll(alice, 'Q?', ['Only one'])).rejects.toThrow(/2 to 4 options/)
    await expect(poll(alice, 'Q?', ['a', 'b', 'c', 'd', 'e'])).rejects.toThrow(/2 to 4 options/)
    await expect(poll(alice, 'Q?', [])).rejects.toThrow(/2 to 4 options/)
    await poll(alice, 'Q?', ['a', 'b', 'c', 'd'])
  })

  it('refuses a blank or long question, a blank or long option, and two options that are the same', async () => {
    await expect(poll(alice, ' \u200b ', ['a', 'b'])).rejects.toThrow(/question/)
    await expect(poll(alice, 'q'.repeat(201), ['a', 'b'])).rejects.toThrow(/question/)
    await poll(alice, 'q'.repeat(200), ['a', 'b'])
    await expect(poll(alice, 'Q?', ['a', ' '])).rejects.toThrow(/each option/)
    await expect(poll(alice, 'Q?', ['a', 'b'.repeat(61)])).rejects.toThrow(/each option/)
    await expect(poll(alice, 'Q?', ['Gym', ' gym'])).rejects.toThrow(/must differ/)
  })

  it('is for members only: not a non-member, not the Ghost, not a visitor', async () => {
    await expect(poll(dana)).rejects.toThrow(/only a member/)
    await expect(poll(ghost)).rejects.toThrow(/only a member/)
    await expect(asAnon(db, `select public.create_poll('Q?', array['a', 'b'])`)).rejects.toThrow(
      DENIED,
    )
  })

  it('cannot be forged with a direct write', async () => {
    await expect(
      asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, body) values ($1, 'poll', 'Q?')`,
        [alice],
      ),
    ).rejects.toThrow(RLS)
    const id = await poll(alice)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.poll_options (post_id, sort_order, label) values ($1, 3, 'x')`,
        [id],
      ),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.poll_votes (post_id, user_id, option_id) values ($1, $2, gen_random_uuid())`,
        [id, alice],
      ),
    ).rejects.toThrow(DENIED)
  })

  it('keeps the post kind rules: a poll has a question and no photo or category', async () => {
    const bad = (sql) => db.query(sql, [alice])
    await expect(
      bad(`insert into public.posts (author_id, kind, body) values ($1, 'poll', '')`),
    ).rejects.toThrow(CHECK)
    await expect(
      bad(
        `insert into public.posts (author_id, kind, body, photo_path) values ($1::uuid, 'poll', 'Q?', $1::text || '/a.jpg')`,
      ),
    ).rejects.toThrow(CHECK)
    await expect(
      bad(
        `insert into public.posts (author_id, kind, body, update_category) values ($1, 'poll', 'Q?', 'general')`,
      ),
    ).rejects.toThrow(CHECK)
    await expect(
      db.query(`insert into public.posts (author_id, kind, body) values (null, 'poll', 'Q?')`),
    ).rejects.toThrow(CHECK)
  })

  it('tells the group about a new poll like any other post', async () => {
    await poll(alice)
    const { rows } = await db.query(
      `select recipient_id from public.notifications where kind = 'post'`,
    )
    expect(rows.map((r) => r.recipient_id)).toEqual([bob])
  })
})

describe('voting', () => {
  it('records one vote per member, shown by name, and lets the member change it', async () => {
    const id = await poll(alice)
    const [gym, run] = await optionsOf(alice, id)
    await vote(alice, gym.id)
    await vote(bob, run.id)
    expect(await votesOf(bob, id)).toEqual([
      { display_name: 'Alice', label: 'Gym' },
      { display_name: 'Bob', label: 'Run' },
    ])
    await vote(bob, gym.id)
    expect(await votesOf(bob, id)).toEqual([
      { display_name: 'Alice', label: 'Gym' },
      { display_name: 'Bob', label: 'Gym' },
    ])
    const { rows } = await db.query(
      'select count(*)::int as n from public.poll_votes where post_id = $1',
      [id],
    )
    expect(rows[0].n).toBe(2)
  })

  it('lets the Ghost read the options and the votes, but never vote', async () => {
    const id = await poll(alice)
    const [gym] = await optionsOf(ghost, id)
    await vote(bob, gym.id)
    expect(await votesOf(ghost, id)).toEqual([{ display_name: 'Bob', label: 'Gym' }])
    await expect(vote(ghost, gym.id)).rejects.toThrow(/only a member/)
  })

  it('gives non-members and visitors nothing to read or call', async () => {
    const id = await poll(alice)
    const [gym] = await optionsOf(alice, id)
    expect(await rowsAs(db, dana, 'select * from public.poll_options')).toEqual([])
    expect(await rowsAs(db, dana, 'select * from public.poll_votes')).toEqual([])
    await expect(vote(dana, gym.id)).rejects.toThrow(/only a member/)
    await expect(asAnon(db, 'select * from public.poll_votes')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select public.vote_in_poll($1)', [gym.id])).rejects.toThrow(DENIED)
  })

  it('refuses an option that does not exist, and never writes a vote directly', async () => {
    await expect(vote(bob, '00000000-0000-4000-8000-000000000000')).rejects.toThrow(
      /does not exist/,
    )
    const id = await poll(alice)
    const [gym] = await optionsOf(alice, id)
    await expect(
      asUser(
        db,
        bob,
        `insert into public.poll_votes (post_id, user_id, option_id) values ($1, $2, $3)`,
        [id, bob, gym.id],
      ),
    ).rejects.toThrow(DENIED)
    await expect(asUser(db, bob, `delete from public.poll_votes`)).rejects.toThrow(DENIED)
  })

  it('cannot vote for an option of another poll under this poll', async () => {
    const first = await poll(alice)
    const second = await poll(alice, 'Other?', ['x', 'y'])
    const [other] = await optionsOf(alice, second)
    await expect(
      db.query(`insert into public.poll_votes (post_id, user_id, option_id) values ($1, $2, $3)`, [
        first,
        bob,
        other.id,
      ]),
    ).rejects.toThrow(/foreign key/)
  })

  it('removes options and votes with the poll, and a voter’s votes with the voter', async () => {
    const id = await poll(alice)
    const [gym] = await optionsOf(alice, id)
    await vote(bob, gym.id)
    await asUser(db, alice, 'delete from public.posts where id = $1', [id])
    const { rows } = await db.query(
      `select (select count(*) from public.poll_options)::int as options, (select count(*) from public.poll_votes)::int as votes`,
    )
    expect(rows[0]).toEqual({ options: 0, votes: 0 })
  })

  it('lets the Ghost delete any poll', async () => {
    const id = await poll(alice)
    expect(
      (await asUser(db, ghost, 'delete from public.posts where id = $1', [id])).affectedRows,
    ).toBe(1)
  })
})
