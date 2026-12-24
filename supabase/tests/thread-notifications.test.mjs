// @vitest-environment node
// Replies and mentions (20261226111000_thread_notifications.sql): who a comment notifies, the priority
// between kinds, merging repeats, and the rules for comments.mention_ids. Runs on PGlite like the other
// database tests. All names and emails are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asUser, createDatabase, createUser, makeMember, resetData } from './harness.mjs'

let db
let alice // the post's author
let bob
let cara
let dana
let outsider // signed in, not a member
let postId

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
  outsider = await createUser(db, { name: 'Outsider', email: 'outsider.fake@example.test' })
  for (const id of [alice, bob, cara, dana]) await makeMember(db, id)
  const { rows } = await asUser(
    db,
    alice,
    `insert into public.posts (author_id, kind, update_category, body)
     values ($1, 'update', 'general', 'fake post') returning id`,
    [alice],
  )
  postId = rows[0].id
  // The new post notified the group; start each test from an empty inbox.
  await db.query('delete from public.notifications')
})

const comment = (userId, mentions = [], body = 'fake comment') =>
  asUser(
    db,
    userId,
    'insert into public.comments (post_id, author_id, body, mention_ids) values ($1, $2, $3, $4)',
    [postId, userId, body, mentions],
  )

/** Every notification as "recipient kind actor", by name, so a test reads like a sentence. */
async function inbox() {
  const { rows } = await db.query(
    `select r.display_name as recipient, n.kind, a.display_name as actor
     from public.notifications n
     join public.profiles r on r.id = n.recipient_id
     left join public.profiles a on a.id = n.actor_id
     order by r.display_name, n.kind, a.display_name`,
  )
  return rows.map((row) => `${row.recipient} ${row.kind} ${row.actor}`)
}

describe('a comment on a post', () => {
  it('notifies the post author with a comment, and no one else when nobody else is in the thread', async () => {
    await comment(bob)
    expect(await inbox()).toEqual(['Alice comment Bob'])
  })

  it('notifies everyone who already commented, except the commenter and the author, as thread_reply', async () => {
    await comment(bob)
    await comment(cara)
    // Cara's comment tells Alice (author, comment) and Bob (earlier commenter, thread_reply).
    expect(await inbox()).toEqual([
      'Alice comment Bob',
      'Alice comment Cara',
      'Bob thread_reply Cara',
    ])
  })

  it('tells the author once even when the author is also an earlier commenter', async () => {
    await comment(alice)
    await comment(bob)
    expect(await inbox()).toEqual(['Alice comment Bob'])
  })

  it('never tells the commenter about their own comment', async () => {
    await comment(bob)
    await comment(bob)
    expect((await inbox()).filter((line) => line.startsWith('Bob '))).toEqual([])
  })

  it('does not notify an earlier commenter who left the group, or turned Activity off', async () => {
    await comment(bob)
    await comment(cara)
    await db.query('delete from public.notifications')
    await db.query('delete from public.memberships where user_id = $1', [bob])
    await comment(dana)
    expect(await inbox()).toEqual(['Alice comment Dana', 'Cara thread_reply Dana'])

    await db.query('delete from public.notifications')
    await db.query(
      'insert into public.notification_preferences (user_id, activity) values ($1, false)',
      [cara],
    )
    await comment(dana)
    expect(await inbox()).toEqual(['Alice comment Dana'])
  })

  it('notifies a thread_reply recipient under the Activity preference only, not Nudges', async () => {
    await comment(bob)
    await db.query('delete from public.notifications')
    await db.query(
      'insert into public.notification_preferences (user_id, nudges) values ($1, false)',
      [bob],
    )
    await comment(cara)
    expect(await inbox()).toEqual(['Alice comment Cara', 'Bob thread_reply Cara'])
  })
})

describe('mentions', () => {
  it('notifies a mentioned member with a mention', async () => {
    await comment(bob, [dana])
    expect(await inbox()).toEqual(['Alice comment Bob', 'Dana mention Bob'])
  })

  it('gives one notification per person per comment: mention beats comment beats thread_reply', async () => {
    await comment(cara)
    // Alice is the author and is mentioned: she gets the mention, not also a comment.
    // Cara commented earlier and is mentioned too: a mention, not also a thread_reply.
    await db.query('delete from public.notifications')
    await comment(bob, [alice, cara])
    expect(await inbox()).toEqual(['Alice mention Bob', 'Cara mention Bob'])
  })

  it('does not notify a mentioned member who has Activity off', async () => {
    await db.query(
      'insert into public.notification_preferences (user_id, activity) values ($1, false)',
      [dana],
    )
    await comment(bob, [dana])
    expect(await inbox()).toEqual(['Alice comment Bob'])
  })

  it('stores the mentions and drops repeats quietly', async () => {
    await comment(bob, [dana, dana, cara])
    const { rows } = await db.query('select mention_ids from public.comments')
    expect([...rows[0].mention_ids].sort()).toEqual([cara, dana].sort())
  })

  it('refuses more than five people', async () => {
    const extra = []
    for (let i = 0; i < 5; i += 1) {
      const id = await createUser(db, { name: `Extra${i}`, email: `extra${i}.fake@example.test` })
      await makeMember(db, id)
      extra.push(id)
    }
    await expect(comment(bob, [...extra, dana])).rejects.toThrow(/at most 5/)
    await comment(bob, extra)
  })

  it('refuses mentioning yourself, a non-member, or nobody in particular', async () => {
    await expect(comment(bob, [bob])).rejects.toThrow(/cannot mention yourself/)
    await expect(comment(bob, [outsider])).rejects.toThrow(/only members/)
    await expect(comment(bob, [null])).rejects.toThrow(/only members/)
    const { rows } = await db.query('select count(*)::int as n from public.comments')
    expect(rows[0].n).toBe(0)
  })

  it('lets the app write mention_ids and defaults it to nobody', async () => {
    await asUser(
      db,
      bob,
      'insert into public.comments (post_id, author_id, body) values ($1, $2, $3)',
      [postId, bob, 'no mentions'],
    )
    const { rows } = await db.query('select mention_ids from public.comments')
    expect(rows[0].mention_ids).toEqual([])
  })
})

describe('repeat notifications', () => {
  it('refreshes the unread notification instead of adding another', async () => {
    await comment(bob)
    const { rows: first } = await db.query('select id, created_at from public.notifications')
    await comment(bob)
    await comment(bob)
    const { rows } = await db.query('select id, created_at from public.notifications')
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(first[0].id)
    expect(new Date(rows[0].created_at).getTime()).toBeGreaterThanOrEqual(
      new Date(first[0].created_at).getTime(),
    )
  })

  it('merges thread replies and mentions from the same person on the same post too', async () => {
    await comment(bob)
    await comment(cara)
    await comment(cara)
    await comment(bob, [dana])
    await comment(bob, [dana])
    expect(await inbox()).toEqual([
      'Alice comment Bob',
      'Alice comment Cara',
      'Bob thread_reply Cara',
      'Cara thread_reply Bob',
      'Dana mention Bob',
    ])
  })

  it('adds a new notification once the earlier one is read, or when someone else comments', async () => {
    await comment(bob)
    await db.query('update public.notifications set read_at = now()')
    await comment(bob)
    await comment(cara)
    const { rows } = await db.query(
      `select count(*)::int as n from public.notifications where recipient_id = $1`,
      [alice],
    )
    expect(rows[0].n).toBe(3)
  })
})

describe('the kinds', () => {
  it('lets the new kinds in and nothing else', async () => {
    for (const kind of ['thread_reply', 'mention', 'streak_risk', 'comeback', 'poke']) {
      await db.query('insert into public.notifications (recipient_id, kind) values ($1, $2)', [
        alice,
        kind,
      ])
    }
    await expect(
      db.query(`insert into public.notifications (recipient_id, kind) values ($1, 'shout')`, [
        alice,
      ]),
    ).rejects.toThrow(/notifications_kind_check/)
  })
})
