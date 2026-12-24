// @vitest-environment node
// Tests for the 10-minute edit window (20261226122000_post_edit_window.sql, D-57), run against PGlite
// with the same harness as rls.test.mjs. All names are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asUser,
  createDatabase,
  createUser,
  makeAdmin,
  makeMember,
  photoPath,
  resetData,
} from './harness.mjs'

const DENIED = /permission denied/
const CHECK = /violates check constraint/
const WINDOW_CLOSED = /10 minutes only/

let db
let alice // member, the author
let bob // member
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
  ghost = await createUser(db, { name: 'Ghost', email: 'ghost.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeAdmin(db, ghost)
})

async function post(author, fields = {}) {
  const row = { kind: 'update', update_category: 'general', body: 'first words', ...fields }
  const result = await asUser(
    db,
    author,
    `insert into public.posts (author_id, kind, update_category, showing_off_category, body, photo_path)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [
      author,
      row.kind,
      row.update_category ?? null,
      row.showing_off_category ?? null,
      row.body,
      row.photo_path ?? null,
    ],
  )
  return result.rows[0].id
}

const edit = (user, id, body) =>
  asUser(db, user, `update public.posts set body = $2 where id = $1`, [id, body])

const stored = async (id) =>
  (await db.query('select body, edited_at from public.posts where id = $1', [id])).rows[0]

/** Moves a post's age (as the owner), to test either side of the window. */
const age = (id, minutes) =>
  db.query(`update public.posts set created_at = now() - make_interval(mins => $2) where id = $1`, [
    id,
    minutes,
  ])

describe('editing a post', () => {
  it('lets the author change the text inside 10 minutes and marks it as edited', async () => {
    const id = await post(alice)
    expect((await stored(id)).edited_at).toBeNull()
    expect((await edit(alice, id, 'better words')).affectedRows).toBe(1)
    const row = await stored(id)
    expect(row.body).toBe('better words')
    expect(row.edited_at).toBeInstanceOf(Date)
  })

  it('does not mark a save that changed nothing', async () => {
    const id = await post(alice)
    await edit(alice, id, 'first words')
    expect((await stored(id)).edited_at).toBeNull()
  })

  it('refuses the edit once the post is 10 minutes old', async () => {
    const id = await post(alice)
    await age(id, 9)
    expect((await edit(alice, id, 'still fine')).affectedRows).toBe(1)
    await age(id, 11)
    // The policy hides the row, so nothing is updated and nothing is changed.
    expect((await edit(alice, id, 'too late')).affectedRows).toBe(0)
    expect((await stored(id)).body).toBe('still fine')
  })

  it('holds the window in the trigger too, whatever the policy says', async () => {
    const id = await post(alice)
    await age(id, 11)
    await db.exec('alter table public.posts disable row level security')
    try {
      await expect(edit(alice, id, 'too late')).rejects.toThrow(WINDOW_CLOSED)
    } finally {
      await db.exec('alter table public.posts enable row level security')
    }
  })

  it('lets a Showing Off post change its caption and a poll its question', async () => {
    const photo = await post(alice, {
      kind: 'showing_off',
      update_category: null,
      showing_off_category: 'hair',
      body: '',
      photo_path: photoPath(alice),
    })
    expect((await edit(alice, photo, 'a caption')).affectedRows).toBe(1)
    const { rows } = await asUser(
      db,
      alice,
      `select public.create_poll('Which one?', array['A', 'B']) as id`,
    )
    expect((await edit(alice, rows[0].id, 'Which one today?')).affectedRows).toBe(1)
  })

  it('keeps the rules of the post: an Update still needs text or a photo', async () => {
    const id = await post(alice)
    await expect(edit(alice, id, '   ')).rejects.toThrow(CHECK)
  })

  it('refuses anyone but the author, the Ghost included', async () => {
    const id = await post(alice)
    expect((await edit(bob, id, 'mine now')).affectedRows).toBe(0)
    expect((await edit(ghost, id, 'mine now')).affectedRows).toBe(0)
    expect((await stored(id)).body).toBe('first words')
  })

  it('never edits a check-in post or a recap, even for the Ghost or the author', async () => {
    await db.query(
      `insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k) values ($1, 7, true, 9)`,
      [alice],
    )
    const checkin = (await db.query(`select id from public.posts where kind = 'checkin'`)).rows[0]
      .id
    expect((await edit(alice, checkin, 'changed')).affectedRows).toBe(0)
    expect((await edit(ghost, checkin, 'changed')).affectedRows).toBe(0)
  })

  it('lets nothing but the text change, and gives clients no way to set edited_at', async () => {
    const id = await post(alice)
    for (const column of [
      'photo_path',
      'kind',
      'author_id',
      'created_at',
      'edited_at',
      'update_category',
    ]) {
      await expect(
        asUser(db, alice, `update public.posts set ${column} = ${column} where id = $1`, [id]),
      ).rejects.toThrow(DENIED)
    }
  })

  it('stops a changed row from sneaking past the column rule through a trigger-level check', async () => {
    const id = await post(alice)
    await db.exec('grant update (created_at) on public.posts to authenticated')
    try {
      await expect(
        asUser(
          db,
          alice,
          `update public.posts set created_at = created_at + interval '1 hour' where id = $1`,
          [id],
        ),
      ).rejects.toThrow(/only the text of a post can be edited/)
    } finally {
      await db.exec('revoke update (created_at) on public.posts from authenticated')
    }
  })

  it('does not let a former member edit', async () => {
    const id = await post(alice)
    await db.query('delete from public.memberships where user_id = $1', [alice])
    expect((await edit(alice, id, 'after leaving')).affectedRows).toBe(0)
  })

  it('leaves comments and reactions uneditable', async () => {
    const id = await post(alice)
    await asUser(
      db,
      bob,
      `insert into public.comments (post_id, author_id, body) values ($1, $2, 'hi')`,
      [id, bob],
    )
    await expect(
      asUser(db, bob, `update public.comments set body = 'changed' where post_id = $1`, [id]),
    ).rejects.toThrow(DENIED)
  })
})
