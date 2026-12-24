// @vitest-environment node
// Notifications and notification preferences (20261215180000_notifications.sql), run against PGlite
// with the same harness as rls.test.mjs. No Docker and no network. All names and emails are fake.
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
const RLS = /row-level security/
const NOT_MEMBER = /only a member can see notifications/

const migration = readFileSync(
  join(import.meta.dirname, '..', 'migrations', '20261215180000_notifications.sql'),
  'utf8',
)

let db
let alice // member
let bob // member
let cara // member
let dana // waiting for approval
let carol // signed in, not a member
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
  carol = await createUser(db, { name: 'Carol', email: 'carol.fake@example.test' })
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeMember(db, cara)
  await makeAdmin(db, ghost)
})

/** A member's update post, as the composer writes it. Returns the post id. */
async function addPost(authorId) {
  const { rows } = await asUser(
    db,
    authorId,
    `insert into public.posts (author_id, kind, update_category, body)
     values ($1, 'update', 'general', 'fake post') returning id`,
    [authorId],
  )
  return rows[0].id
}

const react = (userId, postId, emoji = '🔥') =>
  asUser(db, userId, 'insert into public.reactions (post_id, user_id, emoji) values ($1, $2, $3)', [
    postId,
    userId,
    emoji,
  ])

const comment = (userId, postId, body = 'fake comment') =>
  asUser(db, userId, 'insert into public.comments (post_id, author_id, body) values ($1, $2, $3)', [
    postId,
    userId,
    body,
  ])

/** Notifications held for a person, read as that person (row level security applies). */
// New-post rows are left out here: these tests are about reactions, comments and reminders. The
// 'new posts' tests read them through postInboxOf.
const inboxOf = (userId) =>
  rowsAs(
    db,
    userId,
    `select kind, subject_id, actor_id, read_at from public.notifications
     where kind <> 'post' order by kind`,
  )

/** The new-post rows held for a person, read as that person. */
const postInboxOf = (userId) =>
  rowsAs(
    db,
    userId,
    `select kind, subject_id, actor_id, read_at from public.notifications
     where kind = 'post'`,
  )

/** Every notification row, as the database owner (no row level security). */
const allNotifications = async () =>
  (
    await db.query(
      "select recipient_id, kind, subject_id, actor_id from public.notifications where kind <> 'post' order by kind",
    )
  ).rows

/** Every new-post row, as the database owner. */
const allPostNotifications = async () =>
  (
    await db.query(
      "select recipient_id, kind, subject_id, actor_id from public.notifications where kind = 'post'",
    )
  ).rows

/** The client-style upsert the app uses to save a preference. */
const savePrefs = (userId, { activity, nudges }) =>
  asUser(
    db,
    userId,
    `insert into public.notification_preferences (user_id, activity, nudges, updated_at)
     values ($1, $2, $3, now())
     on conflict (user_id) do update
       set activity = excluded.activity, nudges = excluded.nudges, updated_at = now()`,
    [userId, activity, nudges],
  )

async function checkInToday(userId) {
  await asUser(db, userId, 'insert into public.daily_checkins (user_id) values ($1)', [userId])
}

async function logWeekly(userId) {
  await asUser(
    db,
    userId,
    'insert into public.body_checkins (user_id, weight_kg) values ($1, 80)',
    [userId],
  )
}

describe('activity notifications', () => {
  it('tells the author of a post when someone reacts to it', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    expect(await inboxOf(alice)).toEqual([
      { kind: 'reaction', subject_id: post, actor_id: bob, read_at: null },
    ])
    expect(await inboxOf(bob)).toEqual([])
  })

  const unreact = (userId, postId) =>
    asUser(db, userId, 'delete from public.reactions where post_id = $1 and user_id = $2', [
      postId,
      userId,
    ])

  it('writes one unread notification when a reaction is toggled off and on again', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    await unreact(bob, post)
    await react(bob, post)
    expect(await inboxOf(alice)).toEqual([
      { kind: 'reaction', subject_id: post, actor_id: bob, read_at: null },
    ])
  })

  it('notifies again on a toggle once the earlier reaction has been read', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    await asUser(db, alice, 'select public.mark_notifications_read()')
    await unreact(bob, post)
    await react(bob, post)
    const rows = await inboxOf(alice)
    expect(rows).toHaveLength(2)
    expect(rows.filter((row) => row.read_at === null)).toHaveLength(1)
  })

  it('does not notify anyone about their own reaction or comment', async () => {
    const post = await addPost(alice)
    await react(alice, post)
    await comment(alice, post)
    expect(await inboxOf(alice)).toEqual([])
  })

  it('tells the author about a comment, and not the commenter', async () => {
    const post = await addPost(alice)
    await comment(cara, post, 'nice one')
    expect(await inboxOf(alice)).toEqual([
      { kind: 'comment', subject_id: post, actor_id: cara, read_at: null },
    ])
    expect(await inboxOf(cara)).toEqual([])
  })

  it('notifies every member except the proposer when someone is put up for a vote', async () => {
    const proposal = (await rowsAs(db, alice, 'select public.propose_member($1) as id', [dana]))[0]
      .id
    expect(await inboxOf(bob)).toEqual([
      { kind: 'proposal', subject_id: proposal, actor_id: alice, read_at: null },
    ])
    expect(await inboxOf(cara)).toEqual([
      { kind: 'proposal', subject_id: proposal, actor_id: alice, read_at: null },
    ])
    expect(await inboxOf(alice)).toEqual([])
    expect(await inboxOf(ghost)).toEqual([])
    expect(await inboxOf(dana)).toEqual([])
  })

  it('tells the proposer when the vote is decided (approved)', async () => {
    const proposal = (await rowsAs(db, alice, 'select public.propose_member($1) as id', [dana]))[0]
      .id
    await asUser(db, bob, 'select public.vote_on_proposal($1, true)', [proposal])
    await asUser(db, cara, 'select public.vote_on_proposal($1, true)', [proposal])
    expect(await inboxOf(alice)).toEqual([
      { kind: 'decision', subject_id: proposal, actor_id: null, read_at: null },
    ])
    expect(await inboxOf(bob)).toEqual([
      { kind: 'proposal', subject_id: proposal, actor_id: alice, read_at: null },
    ])
  })

  it('tells the proposer when the vote is decided (rejected)', async () => {
    const proposal = (await rowsAs(db, alice, 'select public.propose_member($1) as id', [dana]))[0]
      .id
    await asUser(db, bob, 'select public.vote_on_proposal($1, false)', [proposal])
    await asUser(db, cara, 'select public.vote_on_proposal($1, false)', [proposal])
    const decisions = (await inboxOf(alice)).filter((n) => n.kind === 'decision')
    expect(decisions).toEqual([
      { kind: 'decision', subject_id: proposal, actor_id: null, read_at: null },
    ])
  })

  it('tells the proposer when the admin admits the candidate directly', async () => {
    const proposal = (await rowsAs(db, alice, 'select public.propose_member($1) as id', [dana]))[0]
      .id
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [dana])
    expect(await inboxOf(alice)).toEqual([
      { kind: 'decision', subject_id: proposal, actor_id: null, read_at: null },
    ])
  })

  it('writes nothing for someone who is no longer a member', async () => {
    const post = await addPost(bob)
    await asUser(db, ghost, 'select public.admin_remove_member($1)', [bob])
    await react(alice, post)
    await comment(cara, post)
    const rows = (await allNotifications()).filter((n) => n.recipient_id === bob)
    expect(rows).toEqual([])
  })

  it('writes nothing for the Ghost, who is not a member', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    await asUser(db, alice, 'select public.propose_member($1)', [dana])
    expect((await allNotifications()).filter((n) => n.recipient_id === ghost)).toEqual([])
  })
})

describe('new posts', () => {
  it('tells every other member with activity on, with the post and its author', async () => {
    const post = await addPost(alice)
    expect(await postInboxOf(bob)).toEqual([
      { kind: 'post', subject_id: post, actor_id: alice, read_at: null },
    ])
    expect(await postInboxOf(cara)).toHaveLength(1)
  })

  it('does not tell the author about their own post', async () => {
    await addPost(alice)
    expect(await postInboxOf(alice)).toEqual([])
  })

  it('tells the group about a Showing Off post too', async () => {
    const post = await asUser(
      db,
      alice,
      `insert into public.posts (author_id, kind, showing_off_category, photo_path)
       values ($1, 'showing_off', 'hair', $2) returning id`,
      [alice, photoPath(alice)],
    )
    expect(await postInboxOf(bob)).toEqual([
      { kind: 'post', subject_id: post.rows[0].id, actor_id: alice, read_at: null },
    ])
  })

  it('skips a member who turned activity off, but not one who only turned nudges off', async () => {
    await savePrefs(bob, { activity: false, nudges: true })
    await savePrefs(cara, { activity: true, nudges: false })
    await addPost(alice)
    expect(await postInboxOf(bob)).toEqual([])
    expect(await postInboxOf(cara)).toHaveLength(1)
  })

  it('does not tell anyone who is not a member, including someone waiting for approval', async () => {
    await addPost(alice)
    expect((await allPostNotifications()).map((row) => row.recipient_id)).not.toContain(dana)
    expect((await allPostNotifications()).map((row) => row.recipient_id)).not.toContain(carol)
    expect((await allPostNotifications()).map((row) => row.recipient_id)).not.toContain(ghost)
  })

  it('does not tell a member who has been removed', async () => {
    await db.query('delete from public.memberships where user_id = $1', [bob])
    await addPost(alice)
    expect((await allPostNotifications()).map((row) => row.recipient_id)).not.toContain(bob)
  })

  it('cannot be run by a client', async () => {
    await expect(asUser(db, alice, 'select public.notify_on_post()')).rejects.toThrow(DENIED)
  })
})

describe('preferences', () => {
  it('stops activity notifications when switched off, and restores them when switched on', async () => {
    await savePrefs(alice, { activity: false, nudges: true })
    const post = await addPost(alice)
    await react(bob, post)
    expect(await inboxOf(alice)).toEqual([])

    await savePrefs(alice, { activity: true, nudges: true })
    await react(cara, post)
    expect(await inboxOf(alice)).toEqual([
      { kind: 'reaction', subject_id: post, actor_id: cara, read_at: null },
    ])
  })

  it('treats a missing preference row as on', async () => {
    await db.exec('delete from public.notification_preferences')
    const post = await addPost(alice)
    await react(bob, post)
    expect(await inboxOf(alice)).toHaveLength(1)
  })

  it('does not let activity switched off suppress the reminders', async () => {
    await savePrefs(bob, { activity: false, nudges: true })
    await db.query('select public.send_checkin_reminders()')
    expect(await inboxOf(bob)).toEqual([
      { kind: 'checkin_reminder', subject_id: null, actor_id: null, read_at: null },
    ])
  })

  it('lets a member save their own preferences, and only their own', async () => {
    await savePrefs(alice, { activity: false, nudges: false })
    const [row] = await rowsAs(
      db,
      alice,
      'select activity, nudges from public.notification_preferences',
    )
    expect(row).toEqual({ activity: false, nudges: false })
    await expect(savePrefs(alice, { activity: true, nudges: true })).resolves.toBeDefined()
    await expect(
      asUser(
        db,
        alice,
        `insert into public.notification_preferences (user_id, activity) values ($1, false)`,
        [bob],
      ),
    ).rejects.toThrow(RLS)
  })

  it('does not let a client read another person preferences', async () => {
    await savePrefs(bob, { activity: false, nudges: false })
    expect(
      await rowsAs(
        db,
        alice,
        'select user_id from public.notification_preferences where user_id = $1',
        [bob],
      ),
    ).toEqual([])
    const own = await rowsAs(db, alice, 'select user_id from public.notification_preferences')
    expect(own.every((row) => row.user_id === alice)).toBe(true)
  })

  it('does not let a client change another person preferences, or their owner', async () => {
    await savePrefs(bob, { activity: true, nudges: true })
    const changed = await asUser(
      db,
      alice,
      'update public.notification_preferences set nudges = false where user_id = $1',
      [bob],
    )
    expect(changed.affectedRows).toBe(0)
    await expect(
      asUser(
        db,
        alice,
        'update public.notification_preferences set user_id = $2 where user_id = $1',
        [alice, bob],
      ),
    ).rejects.toThrow(DENIED)
    const [row] = (
      await db.query('select nudges from public.notification_preferences where user_id = $1', [bob])
    ).rows
    expect(row.nudges).toBe(true)
  })

  it('does not let a client delete a preference row', async () => {
    await expect(asUser(db, alice, 'delete from public.notification_preferences')).rejects.toThrow(
      DENIED,
    )
  })
})

describe('reminders (nudges)', () => {
  it('reminds members who have not checked in today, and only them', async () => {
    await checkInToday(alice)
    const [{ n }] = (await db.query('select public.send_checkin_reminders() as n')).rows
    expect(n).toBe(2)
    expect(await inboxOf(bob)).toEqual([
      { kind: 'checkin_reminder', subject_id: null, actor_id: null, read_at: null },
    ])
    expect(await inboxOf(cara)).toHaveLength(1)
    expect(await inboxOf(alice)).toEqual([])
    expect(await inboxOf(carol)).toEqual([])
    expect(await inboxOf(ghost)).toEqual([])
    expect(await inboxOf(dana)).toEqual([])
  })

  it('reminds each member at most once a day', async () => {
    await db.query('select public.send_checkin_reminders()')
    const again = (await db.query('select public.send_checkin_reminders() as n')).rows[0].n
    expect(again).toBe(0)
    expect(await inboxOf(bob)).toHaveLength(1)
  })

  it('respects the nudges preference', async () => {
    await savePrefs(bob, { activity: true, nudges: false })
    await db.query('select public.send_checkin_reminders()')
    expect(await inboxOf(bob)).toEqual([])
    expect(await inboxOf(cara)).toHaveLength(1)
  })

  it('reminds members for the weekly entry when they have not logged this week', async () => {
    await logWeekly(bob)
    await asUser(
      db,
      cara,
      'insert into public.body_checkins (user_id, is_join, weight_kg) values ($1, true, 81)',
      [cara],
    )
    const [{ n }] = (await db.query('select public.send_weigh_in_reminders() as n')).rows
    // Bob logged this week. Cara has only her join entry, which does not count. Alice has nothing.
    expect(n).toBe(2)
    expect(await inboxOf(bob)).toEqual([])
    expect(await inboxOf(cara)).toEqual([
      { kind: 'weigh_in_reminder', subject_id: null, actor_id: null, read_at: null },
    ])
    expect(await inboxOf(alice)).toHaveLength(1)
    expect(await inboxOf(carol)).toEqual([])
    expect(await inboxOf(ghost)).toEqual([])
  })

  it('respects the nudges preference and does not repeat within the week', async () => {
    await savePrefs(alice, { activity: true, nudges: false })
    await db.query('select public.send_weigh_in_reminders()')
    await db.query('select public.send_weigh_in_reminders()')
    expect(await inboxOf(alice)).toEqual([])
    expect(await inboxOf(bob)).toHaveLength(1)
  })

  it('cannot be called by a signed-in client or by a visitor', async () => {
    for (const fn of ['send_checkin_reminders()', 'send_weigh_in_reminders()']) {
      await expect(asUser(db, alice, `select public.${fn}`)).rejects.toThrow(DENIED)
      await expect(asAnon(db, `select public.${fn}`)).rejects.toThrow(DENIED)
    }
    expect((await allNotifications()).filter((n) => n.kind.endsWith('reminder'))).toEqual([])
  })
})

describe('reading and marking notifications', () => {
  it('lets a recipient read only their own notifications', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    await react(cara, post, '💪')
    expect(await inboxOf(alice)).toHaveLength(2)
    expect(await inboxOf(bob)).toEqual([])
    expect(await inboxOf(carol)).toEqual([])
    expect(await inboxOf(ghost)).toEqual([])
  })

  it('returns the caller newest first, with the actor display name and no email', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    await react(cara, post, '💪')
    // Make the order unambiguous: Bob's notification is the older one.
    await db.exec(
      `update public.notifications set created_at = created_at - interval '1 hour'
       where actor_id = '${bob}'`,
    )
    const rows = await rowsAs(db, alice, 'select * from public.notification_list()')
    expect(rows.map((row) => row.actor_name)).toEqual(['Cara', 'Bob'])
    expect(rows[0]).toMatchObject({ kind: 'reaction', subject_id: post, read_at: null })
    expect(JSON.stringify(rows)).not.toMatch(/@|\.fake|example\.test/)
    expect(Object.keys(rows[0]).sort()).toEqual(
      ['actor_id', 'actor_name', 'created_at', 'id', 'kind', 'read_at', 'subject_id'].sort(),
    )
  })

  it('returns at most 50 notifications', async () => {
    for (let i = 0; i < 55; i += 1) {
      await db.query(
        `insert into public.notifications (recipient_id, kind) values ($1, 'checkin_reminder')`,
        [alice],
      )
    }
    expect(await rowsAs(db, alice, 'select id from public.notification_list()')).toHaveLength(50)
  })

  it('marks only the caller unread notifications read, and says how many', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    await react(cara, post, '💪')
    await react(alice, await addPost(bob))
    const [{ marked }] = await rowsAs(
      db,
      alice,
      'select public.mark_notifications_read() as marked',
    )
    // Bob's and Cara's reactions, and Bob's new post, all unread for Alice.
    expect(marked).toBe(3)
    const aliceRows = await inboxOf(alice)
    expect(aliceRows.every((row) => row.read_at !== null)).toBe(true)
    expect(await inboxOf(bob)).toHaveLength(1)
    expect((await inboxOf(bob))[0].read_at).toBeNull()
  })

  it('lets a recipient set read_at on their own rows, and nothing else', async () => {
    const post = await addPost(alice)
    await react(bob, post)
    const [{ id }] = await rowsAs(db, alice, 'select id from public.notifications')
    const marked = await asUser(
      db,
      alice,
      'update public.notifications set read_at = now() where id = $1',
      [id],
    )
    expect(marked.affectedRows).toBe(1)
    const other = await asUser(
      db,
      bob,
      'update public.notifications set read_at = now() where id = $1',
      [id],
    )
    expect(other.affectedRows).toBe(0)
    await expect(
      asUser(db, alice, 'update public.notifications set kind = $2 where id = $1', [
        id,
        'decision',
      ]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, alice, 'update public.notifications set recipient_id = $2 where id = $1', [
        id,
        bob,
      ]),
    ).rejects.toThrow(DENIED)
  })

  it('does not let a client insert or delete notifications', async () => {
    await expect(
      asUser(
        db,
        alice,
        `insert into public.notifications (recipient_id, kind) values ($1, 'reaction')`,
        [alice],
      ),
    ).rejects.toThrow(DENIED)
    const post = await addPost(alice)
    await react(bob, post)
    await expect(asUser(db, alice, 'delete from public.notifications')).rejects.toThrow(DENIED)
    await expect(asUser(db, bob, 'delete from public.notifications')).rejects.toThrow(DENIED)
    expect(await inboxOf(alice)).toHaveLength(1)
  })

  it('refuses the list and the mark-read call to a signed-in non-member', async () => {
    await expect(asUser(db, carol, 'select * from public.notification_list()')).rejects.toThrow(
      NOT_MEMBER,
    )
    await expect(asUser(db, carol, 'select public.mark_notifications_read()')).rejects.toThrow(
      NOT_MEMBER,
    )
  })

  it('refuses the list and the mark-read call to the Ghost, who has no notifications', async () => {
    await expect(asUser(db, ghost, 'select * from public.notification_list()')).rejects.toThrow(
      NOT_MEMBER,
    )
    await expect(asUser(db, ghost, 'select public.mark_notifications_read()')).rejects.toThrow(
      NOT_MEMBER,
    )
    expect(await rowsAs(db, ghost, 'select id from public.notifications')).toEqual([])
  })
})

describe('visitors without a session (anon)', () => {
  it('gets no notification, preference or function', async () => {
    await expect(asAnon(db, 'select * from public.notifications')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select * from public.notification_preferences')).rejects.toThrow(
      DENIED,
    )
    await expect(asAnon(db, 'select * from public.notification_list()')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select public.mark_notifications_read()')).rejects.toThrow(DENIED)
    await expect(
      asAnon(db, 'select public.wants_notification(gen_random_uuid(), $1)', ['activity']),
    ).rejects.toThrow(DENIED)
  })

  it('cannot run any of the new functions, and the new functions are not executable by anon', async () => {
    const { rows } = await db.query(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname in ('wants_notification', 'notify_on_reaction', 'notify_on_comment',
          'notify_on_proposal', 'notify_on_decision', 'send_checkin_reminders',
          'send_weigh_in_reminders', 'notification_list', 'mark_notifications_read')
        and has_function_privilege('anon', p.oid, 'execute')`)
    expect(rows).toEqual([])
  })
})

describe('function privileges', () => {
  const NEW_FUNCTIONS = [
    'wants_notification',
    'notify_on_post',
    'notify_on_reaction',
    'notify_on_comment',
    'notify_on_proposal',
    'notify_on_decision',
    'send_checkin_reminders',
    'send_weigh_in_reminders',
    'notification_list',
    'mark_notifications_read',
  ]

  it('revokes PUBLIC execute on every new function', async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = any($1)
         and exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')`,
      [NEW_FUNCTIONS],
    )
    expect(rows).toEqual([])
  })

  it('grants authenticated only the list and the mark-read call', async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = any($1)
         and has_function_privilege('authenticated', p.oid, 'execute')
       order by p.proname`,
      [NEW_FUNCTIONS],
    )
    expect(rows.map((r) => r.proname)).toEqual(['mark_notifications_read', 'notification_list'])
  })

  it('enables row level security on both new tables', async () => {
    const { rows } = await db.query(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('notifications', 'notification_preferences')
        and c.relrowsecurity`)
    expect(rows.map((r) => r.relname).sort()).toEqual(['notification_preferences', 'notifications'])
  })
})

describe('pg_cron schedule', () => {
  const BEGIN = '-- pg-cron:begin\n'
  const END = '-- pg-cron:end\n'

  it('is skipped where pg_cron is not installed, so the migration still runs', async () => {
    const parts = migration.split(BEGIN)
    expect(parts).toHaveLength(2)
    const block = parts[1].split(END)[0]
    expect(block).toContain("'30 16 * * *'")
    expect(block).toContain("'30 2 * * 1'")
    expect(block).toContain('send_checkin_reminders')
    expect(block).toContain('send_weigh_in_reminders')

    const { rows } = await db.query(
      `select count(*)::int as n from pg_available_extensions where name = 'pg_cron'`,
    )
    expect(rows[0].n).toBe(0)
    await expect(db.exec(block)).resolves.toBeDefined()

    const schema = await db.query(
      `select count(*)::int as n from pg_namespace where nspname = 'cron'`,
    )
    expect(schema.rows[0].n).toBe(0)
  })
})
