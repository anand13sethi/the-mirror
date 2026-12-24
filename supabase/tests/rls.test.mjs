// @vitest-environment node
// Row level security and constraint tests for supabase/migrations, run against PGlite with a small
// Supabase shim (supabase/tests/supabase-shim.sql). No Docker and no network. See docs/database.md
// for what this does and does not cover.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asAnon,
  asUser,
  createDatabase,
  createUser,
  makeAdmin,
  makeMember,
  migrationFiles,
  photoPath,
  resetData,
  rowsAs,
} from './harness.mjs'

const RLS = /row-level security/
const DENIED = /permission denied/
const UNIQUE = /duplicate key value/
const CHECK = /violates check constraint/

let db
let alice // member
let bob // member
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
  alice = await createUser(db, { name: 'Alice' })
  bob = await createUser(db, { name: 'Bob' })
  carol = await createUser(db, { name: 'Carol' })
  ghost = await createUser(db, { name: 'Ghost' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeAdmin(db, ghost)
})

const count = async (userId, table) =>
  Number((await rowsAs(db, userId, `select count(*) as n from ${table}`))[0].n)

async function addPost(authorId, fields = {}) {
  const row = {
    kind: 'update',
    update_category: 'general',
    body: 'hello',
    showing_off_category: null,
    photo_path: null,
    ...fields,
  }
  const result = await asUser(
    db,
    authorId,
    `insert into public.posts (author_id, kind, update_category, showing_off_category, body, photo_path)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [authorId, row.kind, row.update_category, row.showing_off_category, row.body, row.photo_path],
  )
  return result.rows[0].id
}

describe('migrations', () => {
  it('loads at least the core schema migration', () => {
    expect(migrationFiles()).toContain('20261215120000_core_schema.sql')
  })

  it('enables row level security on every public table', async () => {
    const { rows } = await db.query(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)
    expect(rows).toEqual([])
  })

  it('stores no email in the public schema', async () => {
    const { rows } = await db.query(`
      select table_name, column_name from information_schema.columns
      where table_schema = 'public' and column_name ilike '%mail%'`)
    expect(rows).toEqual([])
  })

  it('gives new tables no client privileges by default', async () => {
    await db.exec(
      'create table public.zz_future (id int); alter table public.zz_future enable row level security',
    )
    await expect(asAnon(db, 'select * from public.zz_future')).rejects.toThrow(DENIED)
    await expect(asUser(db, alice, 'select * from public.zz_future')).rejects.toThrow(DENIED)
    await db.exec('drop table public.zz_future')
  })
})

describe('clean_text', () => {
  const clean = async (text) =>
    (await db.query('select public.clean_text($1) as t', [text])).rows[0].t

  it('trims both ends only, including Unicode spaces and zero-width characters', async () => {
    expect(await clean('  a b  ')).toBe('a b')
    expect(await clean('\t\r\n a\u00a0b \u200b\u2003\ufeff')).toBe('a\u00a0b')
    expect(await clean('a\u200bb')).toBe('a\u200bb')
    expect(await clean('\u200b\u3000')).toBe('')
    expect(await clean(null)).toBeNull()
  })

  it('is callable by signed-in users (check constraints need it) but not by visitors', async () => {
    expect((await asUser(db, alice, `select public.clean_text(' x ') as t`)).rows[0].t).toBe('x')
    await expect(asAnon(db, `select public.clean_text(' x ')`)).rejects.toThrow(DENIED)
  })
})

describe('time helpers', () => {
  it('week_start returns the Monday of the week', async () => {
    const { rows } = await db.query(`
      select public.week_start('2026-12-14')::text as mon, public.week_start('2026-12-16')::text as wed,
             public.week_start('2026-12-20')::text as sun, public.week_start('2026-12-21')::text as next`)
    expect(rows[0]).toEqual({
      mon: '2026-12-14',
      wed: '2026-12-14',
      sun: '2026-12-14',
      next: '2026-12-21',
    })
  })

  it('ist_today follows Asia/Kolkata whatever the session time zone is', async () => {
    const expected = (await db.query(`select (now() at time zone 'Asia/Kolkata')::date::text as d`))
      .rows[0].d
    for (const zone of ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
      await db.exec(`set time zone '${zone}'`)
      expect((await db.query('select public.ist_today()::text as d')).rows[0].d).toBe(expected)
    }
    await db.exec('reset time zone')
  })
})

describe('profiles', () => {
  const nameOf = async (id) =>
    (await db.query('select display_name from public.profiles where id = $1', [id])).rows[0]
      .display_name

  it('uses the trimmed display_name metadata', async () => {
    expect(await nameOf(await createUser(db, { name: '  Dana  ' }))).toBe('Dana')
  })

  it('falls back to "Member" and never uses the email', async () => {
    const cases = [
      { email: 'jane.doe@example.com', metadata: {} },
      { email: 'sam@example.com', name: '   ' },
      { email: 'sam2@example.com', metadata: { display_name: 42 } },
      { email: 'sam3@example.com', metadata: { display_name: null } },
      { email: 'sam4@example.com', metadata: { display_name: ['x'] } },
      { email: 'sam5@example.com', name: '\t\n\u00a0\u200b\ufeff' },
      { email: '@example.com', metadata: {} },
    ]
    for (const user of cases) {
      expect(await nameOf(await createUser(db, user))).toBe('Member')
    }
  })

  it('trims tabs, line breaks, no-break spaces and zero-width characters', async () => {
    expect(await nameOf(await createUser(db, { name: '\u200b \tDana\n\u00a0\ufeff' }))).toBe('Dana')
    expect(await nameOf(await createUser(db, { name: 'x'.repeat(39) + ' \u200b' + 'y' }))).toBe(
      'x'.repeat(39),
    )
  })

  it('does not let a user set a name that is blank or has outer whitespace', async () => {
    for (const bad of ['', '   ', '\u200b', ' Alicia', 'Alicia\u00a0']) {
      await expect(
        asUser(db, alice, 'update public.profiles set display_name = $2 where id = $1', [
          alice,
          bad,
        ]),
      ).rejects.toThrow(CHECK)
    }
  })

  it('cuts long names to 40 characters so sign-up cannot fail', async () => {
    const name = await nameOf(await createUser(db, { name: 'x'.repeat(80) }))
    expect(name).toHaveLength(40)
  })

  it('lets a signed-in non-member read only their own profile', async () => {
    const rows = await rowsAs(db, carol, 'select id from public.profiles')
    expect(rows).toEqual([{ id: carol }])
  })

  it('lets a member read the profiles of members only', async () => {
    const ids = (await rowsAs(db, alice, 'select id from public.profiles')).map((r) => r.id)
    expect(ids.sort()).toEqual([alice, bob].sort())
  })

  it('lets the admin read every profile', async () => {
    expect(await count(ghost, 'public.profiles')).toBe(4)
  })

  it('lets a user change only their own display name', async () => {
    await asUser(db, alice, 'update public.profiles set display_name = $2 where id = $1', [
      alice,
      'Alicia',
    ])
    expect(await nameOf(alice)).toBe('Alicia')

    const other = await asUser(
      db,
      alice,
      'update public.profiles set display_name = $2 where id = $1',
      [bob, 'Hacked'],
    )
    expect(other.affectedRows).toBe(0)
    expect(await nameOf(bob)).toBe('Bob')

    await expect(
      asUser(db, alice, 'update public.profiles set created_at = now() where id = $1', [alice]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, alice, 'update public.profiles set display_name = $2 where id = $1', [alice, '']),
    ).rejects.toThrow(CHECK)
  })

  it('does not let clients insert or delete profiles', async () => {
    await expect(
      asUser(
        db,
        carol,
        `insert into public.profiles (id, display_name) values (gen_random_uuid(), 'x')`,
      ),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, alice, 'delete from public.profiles where id = $1', [alice]),
    ).rejects.toThrow(DENIED)
  })
})

describe('a signed-in non-member', () => {
  it('sees nothing in the group tables', async () => {
    const tables = [
      'memberships',
      'posts',
      'daily_checkins',
      'body_checkins',
      'reactions',
      'comments',
    ]
    await asUser(
      db,
      alice,
      'insert into public.daily_checkins (user_id, sleep_hours) values ($1, 8)',
      [alice],
    )
    await addPost(alice)
    for (const table of tables) expect(await count(carol, `public.${table}`)).toBe(0)
  })

  it('cannot write anything', async () => {
    await expect(
      asUser(
        db,
        carol,
        `insert into public.posts (author_id, kind, update_category, body) values ($1, 'update', 'general', 'hi')`,
        [carol],
      ),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(db, carol, 'insert into public.daily_checkins (user_id) values ($1)', [carol]),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(
        db,
        carol,
        'insert into public.body_checkins (user_id, is_join, weight_kg) values ($1, true, 70)',
        [carol],
      ),
    ).rejects.toThrow(RLS)
  })

  it('is told by is_member() and is_admin()', async () => {
    const [row] = await rowsAs(db, carol, 'select public.is_member() as m, public.is_admin() as a')
    expect(row).toEqual({ m: false, a: false })
  })

  it('cannot read the admin table', async () => {
    await expect(asUser(db, carol, 'select * from public.app_admins')).rejects.toThrow(DENIED)
    await expect(asUser(db, alice, 'select * from public.app_admins')).rejects.toThrow(DENIED)
  })
})

describe('members and the group', () => {
  it('lets a member read what other members posted and logged, but not their body metrics', async () => {
    await asUser(
      db,
      bob,
      'insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k) values ($1, 7, true, 9.5)',
      [bob],
    )
    await asUser(
      db,
      bob,
      'insert into public.body_checkins (user_id, is_join, weight_kg) values ($1, true, 80)',
      [bob],
    )
    const post = await addPost(bob)
    await asUser(
      db,
      bob,
      'insert into public.comments (post_id, author_id, body) values ($1, $2, $3)',
      [post, bob, 'first'],
    )
    await asUser(
      db,
      bob,
      `insert into public.reactions (post_id, user_id, emoji) values ($1, $2, '🔥')`,
      [post, bob],
    )

    expect(await count(alice, 'public.posts')).toBe(2) // the update and the check-in post
    expect(await count(alice, 'public.daily_checkins')).toBe(1)
    expect(await count(alice, 'public.body_checkins')).toBe(0)
    expect(await count(bob, 'public.body_checkins')).toBe(1)
    expect(await count(alice, 'public.comments')).toBe(1)
    expect(await count(alice, 'public.reactions')).toBe(1)
    expect(await count(alice, 'public.memberships')).toBe(2)
  })

  it('lets the admin read everything', async () => {
    await addPost(alice)
    await asUser(db, alice, 'insert into public.daily_checkins (user_id) values ($1)', [alice])
    expect(await count(ghost, 'public.posts')).toBe(2)
    expect(await count(ghost, 'public.daily_checkins')).toBe(1)
    expect(await count(ghost, 'public.memberships')).toBe(2)
  })

  it('does not let a member act as someone else', async () => {
    const post = await addPost(bob)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, update_category, body) values ($1, 'update', 'general', 'x')`,
        [bob],
      ),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(db, alice, 'insert into public.daily_checkins (user_id) values ($1)', [bob]),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(db, alice, 'insert into public.body_checkins (user_id, is_join) values ($1, true)', [
        bob,
      ]),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.reactions (post_id, user_id, emoji) values ($1, $2, '🔥')`,
        [post, bob],
      ),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(
        db,
        alice,
        'insert into public.comments (post_id, author_id, body) values ($1, $2, $3)',
        [post, bob, 'x'],
      ),
    ).rejects.toThrow(RLS)
  })

  it('does not let the admin post, check in or comment (it is not a member)', async () => {
    await expect(
      asUser(
        db,
        ghost,
        `insert into public.posts (author_id, kind, update_category, body) values ($1, 'update', 'general', 'x')`,
        [ghost],
      ),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(db, ghost, 'insert into public.daily_checkins (user_id) values ($1)', [ghost]),
    ).rejects.toThrow(RLS)
    const post = await addPost(alice)
    await expect(
      asUser(
        db,
        ghost,
        'insert into public.comments (post_id, author_id, body) values ($1, $2, $3)',
        [post, ghost, 'x'],
      ),
    ).rejects.toThrow(RLS)
  })
})

describe('posts', () => {
  it('accepts an update with a category and text, or a photo alone', async () => {
    await addPost(alice, { body: 'ran 5k', update_category: 'workout' })
    await addPost(alice, { body: '', photo_path: photoPath(alice) })
    expect(await count(alice, 'public.posts')).toBe(2)
  })

  it('rejects an update without a category, or with no text and no photo', async () => {
    await expect(addPost(alice, { update_category: null })).rejects.toThrow(CHECK)
    await expect(addPost(alice, { body: '   ' })).rejects.toThrow(CHECK)
    for (const blank of ['\t', '\n', '\u00a0', '\u200b', '\u2003', '\ufeff', ' \u200b\n ']) {
      await expect(addPost(alice, { body: blank })).rejects.toThrow(CHECK)
    }
    await expect(addPost(alice, { showing_off_category: 'hair' })).rejects.toThrow(CHECK)
  })

  it('requires a category and a photo for a showing_off post', async () => {
    const photo = photoPath(alice)
    await addPost(alice, {
      kind: 'showing_off',
      update_category: null,
      showing_off_category: 'face_skin',
      photo_path: photo,
      body: '',
    })
    await expect(
      addPost(alice, {
        kind: 'showing_off',
        update_category: null,
        showing_off_category: 'face_skin',
        photo_path: null,
      }),
    ).rejects.toThrow(CHECK)
    await expect(
      addPost(alice, {
        kind: 'showing_off',
        update_category: null,
        showing_off_category: null,
        photo_path: photo,
      }),
    ).rejects.toThrow(CHECK)
  })

  it("requires the photo to sit in the author's own storage folder", async () => {
    await expect(addPost(alice, { photo_path: `${bob}/x.jpg` })).rejects.toThrow(CHECK)
    await expect(addPost(alice, { photo_path: 'x.jpg' })).rejects.toThrow(CHECK)
  })

  it('caps the text at 1000 characters', async () => {
    await addPost(alice, { body: 'a'.repeat(1000) })
    await expect(addPost(alice, { body: 'a'.repeat(1001) })).rejects.toThrow(CHECK)
  })

  it('does not let a client create a check-in post', async () => {
    await expect(
      asUser(db, alice, `insert into public.posts (author_id, kind) values ($1, 'checkin')`, [
        alice,
      ]),
    ).rejects.toThrow(RLS)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.posts (author_id, kind, checkin_id) values ($1, 'checkin', gen_random_uuid())`,
        [alice],
      ),
    ).rejects.toThrow(DENIED)
  })

  // D-34 said posts are never edited. Since D-57 the author can change the text for 10 minutes; the
  // rest of that rule is in post-edit.test.mjs. Nothing else about a post can be changed.
  it('can change only its text, and only for its author', async () => {
    const post = await addPost(alice)
    await expect(
      asUser(db, alice, `update public.posts set photo_path = null where id = $1`, [post]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, alice, `update public.posts set kind = 'showing_off' where id = $1`, [post]),
    ).rejects.toThrow(DENIED)
    const bobEdit = await asUser(
      db,
      bob,
      `update public.posts set body = 'changed' where id = $1`,
      [post],
    )
    expect(bobEdit.affectedRows).toBe(0)
    const ghostEdit = await asUser(
      db,
      ghost,
      `update public.posts set body = 'changed' where id = $1`,
      [post],
    )
    expect(ghostEdit.affectedRows).toBe(0)
  })

  it('can be deleted by its author and by the admin, not by another member', async () => {
    const mine = await addPost(alice)
    const bobs = await addPost(bob)

    expect(
      (await asUser(db, bob, 'delete from public.posts where id = $1', [mine])).affectedRows,
    ).toBe(0)
    expect(
      (await asUser(db, alice, 'delete from public.posts where id = $1', [mine])).affectedRows,
    ).toBe(1)
    expect(
      (await asUser(db, carol, 'delete from public.posts where id = $1', [bobs])).affectedRows,
    ).toBe(0)
    expect(
      (await asUser(db, ghost, 'delete from public.posts where id = $1', [bobs])).affectedRows,
    ).toBe(1)
  })

  it('keeps a check-in post: its author cannot delete it, the admin can', async () => {
    await asUser(
      db,
      alice,
      'insert into public.daily_checkins (user_id, sleep_hours) values ($1, 7)',
      [alice],
    )
    const post = (await db.query(`select id from public.posts where kind = 'checkin'`)).rows[0].id
    expect(
      (await asUser(db, alice, 'delete from public.posts where id = $1', [post])).affectedRows,
    ).toBe(0)
    expect(
      (await asUser(db, bob, 'delete from public.posts where id = $1', [post])).affectedRows,
    ).toBe(0)
    expect(await count(alice, 'public.posts')).toBe(1)
    expect(
      (await asUser(db, ghost, 'delete from public.posts where id = $1', [post])).affectedRows,
    ).toBe(1)
  })

  it('takes its comments and reactions with it when deleted', async () => {
    const post = await addPost(alice)
    await asUser(
      db,
      bob,
      'insert into public.comments (post_id, author_id, body) values ($1, $2, $3)',
      [post, bob, 'x'],
    )
    await asUser(
      db,
      bob,
      `insert into public.reactions (post_id, user_id, emoji) values ($1, $2, '💪')`,
      [post, bob],
    )
    await asUser(db, alice, 'delete from public.posts where id = $1', [post])
    expect(await count(bob, 'public.comments')).toBe(0)
    expect(await count(bob, 'public.reactions')).toBe(0)
  })
})

describe('daily check-ins', () => {
  const insertToday = (
    userId,
    sql = 'insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k) values ($1, 7.5, true, 8.5) returning id, day::text as day',
  ) => asUser(db, userId, sql, [userId])

  it('accepts today (IST), stored with that day', async () => {
    const { rows } = await insertToday(alice)
    const today = (await db.query('select public.ist_today()::text as d')).rows[0].d
    expect(rows[0].day).toBe(today)
  })

  it('accepts blank fields and stores them as null', async () => {
    await insertToday(alice, 'insert into public.daily_checkins (user_id) values ($1)')
    const [row] = await rowsAs(
      db,
      alice,
      'select sleep_hours, workout, steps_k from public.daily_checkins',
    )
    expect(row).toEqual({ sleep_hours: null, workout: null, steps_k: null })
  })

  it('allows only one check-in per day', async () => {
    await insertToday(alice)
    await expect(insertToday(alice)).rejects.toThrow(UNIQUE)
    await insertToday(bob) // someone else is unaffected
  })

  it('rejects any day other than today', async () => {
    for (const offset of ['- 1', '+ 1', '- 7']) {
      await expect(
        asUser(
          db,
          alice,
          `insert into public.daily_checkins (user_id, day) values ($1, public.ist_today() ${offset})`,
          [alice],
        ),
      ).rejects.toThrow(RLS)
    }
  })

  it('cannot be edited or deleted, by the owner or the admin', async () => {
    await insertToday(alice)
    for (const user of [alice, ghost]) {
      await expect(
        asUser(db, user, 'update public.daily_checkins set sleep_hours = 9'),
      ).rejects.toThrow(DENIED)
      await expect(asUser(db, user, 'delete from public.daily_checkins')).rejects.toThrow(DENIED)
    }
  })

  it('does not let a client choose the id or the created_at time', async () => {
    await expect(
      asUser(
        db,
        alice,
        'insert into public.daily_checkins (user_id, id) values ($1, gen_random_uuid())',
        [alice],
      ),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(
        db,
        alice,
        `insert into public.daily_checkins (user_id, created_at) values ($1, now() - interval '2 days')`,
        [alice],
      ),
    ).rejects.toThrow(DENIED)
  })

  it('checks the value ranges', async () => {
    // Sleep accepts any zero or positive number of hours (history_and_alerts); negative is refused.
    await expect(
      asUser(
        db,
        alice,
        'insert into public.daily_checkins (user_id, sleep_hours) values ($1, -1)',
        [alice],
      ),
    ).rejects.toThrow(CHECK)
    await expect(
      asUser(db, alice, 'insert into public.daily_checkins (user_id, steps_k) values ($1, -1)', [
        alice,
      ]),
    ).rejects.toThrow(CHECK)
    await expect(
      asUser(db, alice, 'insert into public.daily_checkins (user_id, steps_k) values ($1, 101)', [
        alice,
      ]),
    ).rejects.toThrow(CHECK)
  })

  it('creates a matching check-in post that members can read', async () => {
    const { rows } = await insertToday(alice)
    const posts = await rowsAs(
      db,
      bob,
      `select author_id, kind, checkin_id, body from public.posts`,
    )
    expect(posts).toEqual([
      { author_id: alice, kind: 'checkin', checkin_id: rows[0].id, body: expect.any(String) },
    ])
    // The default check-in (7.5 hours, a workout, 8.5K steps) is written as its two lines.
    expect(posts[0].body).toMatch(
      /^Sleep 7\.5h · Worked out · 8\.5K steps\nWins: a proper night of sleep, you actually trained, 8K\+ steps, the legs did the talking\. /,
    )
  })

  it('removes the check-in post if the check-in is removed (by the owner of the database)', async () => {
    await insertToday(alice)
    await db.exec('delete from public.daily_checkins')
    expect(await count(alice, 'public.posts')).toBe(0)
  })
})

describe('body check-ins', () => {
  it('accepts a join entry and a weekly entry for the current week', async () => {
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, is_join, weight_kg, waist_cm, body_fat_pct) values ($1, true, 80.5, 90.5, 20.5)',
      [alice],
    )
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, weight_kg) values ($1, 80)',
      [alice],
    )
    expect(await count(alice, 'public.body_checkins')).toBe(2)
  })

  it('is readable only by its owner: no other member, no one outside the group, not the Ghost', async () => {
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, is_join, weight_kg, waist_cm, body_fat_pct) values ($1, true, 80.5, 90.5, 20.5)',
      [alice],
    )
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, weight_kg) values ($1, 80)',
      [alice],
    )
    expect(await count(alice, 'public.body_checkins')).toBe(2)
    expect(await count(bob, 'public.body_checkins')).toBe(0)
    expect(await count(carol, 'public.body_checkins')).toBe(0)
    expect(await count(ghost, 'public.body_checkins')).toBe(0)
    // Asking for the person's rows by name changes nothing: the policy filters them out.
    for (const reader of [bob, carol, ghost]) {
      expect(
        await rowsAs(db, reader, 'select weight_kg from public.body_checkins where user_id = $1', [
          alice,
        ]),
      ).toEqual([])
    }
  })

  it('stays with its owner after they leave the group', async () => {
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, is_join, weight_kg) values ($1, true, 80)',
      [alice],
    )
    await asUser(db, ghost, 'select public.admin_remove_member($1)', [alice])
    expect(await count(alice, 'public.body_checkins')).toBe(1)
    expect(await count(bob, 'public.body_checkins')).toBe(0)
  })

  it('stores blanks as null ("not logged")', async () => {
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, is_join) values ($1, true)',
      [alice],
    )
    const [row] = await rowsAs(
      db,
      alice,
      'select weight_kg, waist_cm, body_fat_pct from public.body_checkins',
    )
    expect(row).toEqual({ weight_kg: null, waist_cm: null, body_fat_pct: null })
  })

  it('allows one join entry per person and one weekly entry per person per week', async () => {
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, is_join) values ($1, true)',
      [alice],
    )
    await expect(
      asUser(db, alice, 'insert into public.body_checkins (user_id, is_join) values ($1, true)', [
        alice,
      ]),
    ).rejects.toThrow(UNIQUE)
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, weight_kg) values ($1, 80)',
      [alice],
    )
    await expect(
      asUser(db, alice, 'insert into public.body_checkins (user_id, weight_kg) values ($1, 81)', [
        alice,
      ]),
    ).rejects.toThrow(UNIQUE)
    await asUser(db, bob, 'insert into public.body_checkins (user_id, is_join) values ($1, true)', [
      bob,
    ])
  })

  it('rejects a week other than the current one', async () => {
    for (const offset of ['- 7', '+ 7']) {
      await expect(
        asUser(
          db,
          alice,
          `insert into public.body_checkins (user_id, week_start) values ($1, public.week_start(public.ist_today()) ${offset})`,
          [alice],
        ),
      ).rejects.toThrow(RLS)
    }
  })

  it('rejects a week_start that is not a Monday (the table constraint, as the database owner)', async () => {
    await expect(
      db.query(
        `insert into public.body_checkins (user_id, week_start) values ($1, public.week_start(public.ist_today()) + 1)`,
        [alice],
      ),
    ).rejects.toThrow(CHECK)
  })

  it('checks the value ranges', async () => {
    for (const column of ['weight_kg', 'waist_cm', 'body_fat_pct']) {
      await expect(
        asUser(db, alice, `insert into public.body_checkins (user_id, ${column}) values ($1, 0)`, [
          alice,
        ]),
      ).rejects.toThrow(CHECK)
    }
    await expect(
      asUser(
        db,
        alice,
        'insert into public.body_checkins (user_id, body_fat_pct) values ($1, 81)',
        [alice],
      ),
    ).rejects.toThrow(CHECK)
  })

  it('cannot be edited or deleted', async () => {
    await asUser(
      db,
      alice,
      'insert into public.body_checkins (user_id, weight_kg) values ($1, 80)',
      [alice],
    )
    for (const user of [alice, ghost]) {
      await expect(
        asUser(db, user, 'update public.body_checkins set weight_kg = 70'),
      ).rejects.toThrow(DENIED)
      await expect(asUser(db, user, 'delete from public.body_checkins')).rejects.toThrow(DENIED)
    }
  })
})

describe('reactions', () => {
  let post
  beforeEach(async () => {
    post = await addPost(alice)
  })
  const react = (userId, emoji) =>
    asUser(
      db,
      userId,
      'insert into public.reactions (post_id, user_id, emoji) values ($1, $2, $3)',
      [post, userId, emoji],
    )

  it('lets members react to any post, including with several emojis', async () => {
    await react(bob, '🔥')
    await react(bob, '💪')
    await react(alice, '🙌')
    expect(await count(alice, 'public.reactions')).toBe(3)
  })

  it('allows each emoji once per person per post, and only the fixed set', async () => {
    await react(bob, '👏')
    await expect(react(bob, '👏')).rejects.toThrow(UNIQUE)
    await expect(react(bob, '🍕')).rejects.toThrow(CHECK)
    for (const emoji of ['🔥', '💪', '😂', '💀', '🙌']) await react(alice, emoji)
  })

  it('lets a person remove only their own reaction', async () => {
    await react(bob, '🔥')
    expect((await asUser(db, alice, 'delete from public.reactions')).affectedRows).toBe(0)
    expect((await asUser(db, bob, 'delete from public.reactions')).affectedRows).toBe(1)
  })

  it('is closed to non-members and cannot be edited', async () => {
    await expect(react(carol, '🔥')).rejects.toThrow(RLS)
    await react(bob, '🔥')
    await expect(asUser(db, bob, `update public.reactions set emoji = '💪'`)).rejects.toThrow(
      DENIED,
    )
    expect(await count(carol, 'public.reactions')).toBe(0)
  })
})

describe('comments', () => {
  let post
  beforeEach(async () => {
    post = await addPost(alice)
  })
  const comment = (userId, body) =>
    asUser(
      db,
      userId,
      'insert into public.comments (post_id, author_id, body) values ($1, $2, $3) returning id',
      [post, userId, body],
    )

  it('lets members comment, with 1 to 500 characters', async () => {
    await comment(bob, 'nice')
    await comment(bob, 'a'.repeat(500))
    await expect(comment(bob, '')).rejects.toThrow(CHECK)
    await expect(comment(bob, '   ')).rejects.toThrow(CHECK)
    for (const blank of ['\t', '\n', '\u00a0', '\u200b', '\u3000', '\ufeff', ' \u200b\n ']) {
      await expect(comment(bob, blank)).rejects.toThrow(CHECK)
    }
    await expect(comment(bob, 'a'.repeat(501))).rejects.toThrow(CHECK)
  })

  it('is closed to non-members', async () => {
    await expect(comment(carol, 'hi')).rejects.toThrow(RLS)
  })

  it('can be deleted by its author and by the admin, not by another member', async () => {
    const first = (await comment(bob, 'one')).rows[0].id
    const second = (await comment(bob, 'two')).rows[0].id
    expect(
      (await asUser(db, alice, 'delete from public.comments where id = $1', [first])).affectedRows,
    ).toBe(0)
    expect(
      (await asUser(db, bob, 'delete from public.comments where id = $1', [first])).affectedRows,
    ).toBe(1)
    expect(
      (await asUser(db, ghost, 'delete from public.comments where id = $1', [second])).affectedRows,
    ).toBe(1)
  })

  it('cannot be edited', async () => {
    await comment(bob, 'one')
    await expect(asUser(db, bob, `update public.comments set body = 'changed'`)).rejects.toThrow(
      DENIED,
    )
  })
})

describe('membership and the admin role', () => {
  it('does not let clients write memberships or admins directly', async () => {
    await expect(
      asUser(db, carol, 'insert into public.memberships (user_id) values ($1)', [carol]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, alice, 'delete from public.memberships where user_id = $1', [bob]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, ghost, 'insert into public.memberships (user_id) values ($1)', [carol]),
    ).rejects.toThrow(DENIED)
    await expect(
      asUser(db, carol, 'insert into public.app_admins (user_id) values ($1)', [carol]),
    ).rejects.toThrow(DENIED)
  })

  it('lets only the admin admit and remove members', async () => {
    await expect(
      asUser(db, carol, 'select public.admin_admit_member($1)', [carol]),
    ).rejects.toThrow(/only an admin/)
    await expect(
      asUser(db, alice, 'select public.admin_admit_member($1)', [carol]),
    ).rejects.toThrow(/only an admin/)
    await expect(asUser(db, alice, 'select public.admin_remove_member($1)', [bob])).rejects.toThrow(
      /only an admin/,
    )
    expect(await count(ghost, 'public.memberships')).toBe(2)
  })

  it('makes an admitted person a member who can see the group, and records who admitted them', async () => {
    await expect(asUser(db, carol, 'select * from public.posts')).resolves.toMatchObject({
      rows: [],
    })
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [carol])
    const [membership] = await rowsAs(
      db,
      carol,
      'select admitted_by from public.memberships where user_id = $1',
      [carol],
    )
    expect(membership.admitted_by).toBe(ghost)
    const [row] = await rowsAs(db, carol, 'select public.is_member() as m')
    expect(row.m).toBe(true)
    expect(await count(carol, 'public.profiles')).toBe(3)
  })

  it('admitting twice is harmless', async () => {
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [carol])
    await asUser(db, ghost, 'select public.admin_admit_member($1)', [carol])
    expect(await count(ghost, 'public.memberships')).toBe(3)
  })

  it('removes a member, who then loses access', async () => {
    await asUser(db, ghost, 'select public.admin_remove_member($1)', [bob])
    expect(await count(bob, 'public.posts')).toBe(0)
    expect(await count(bob, 'public.profiles')).toBe(1)
    await expect(
      asUser(db, bob, 'insert into public.daily_checkins (user_id) values ($1)', [bob]),
    ).rejects.toThrow(RLS)
  })

  it('keeps the admin out of the membership table, both ways', async () => {
    await expect(
      asUser(db, ghost, 'select public.admin_admit_member($1)', [ghost]),
    ).rejects.toThrow(/admin cannot be a member/)
    await expect(
      db.query('insert into public.memberships (user_id) values ($1)', [ghost]),
    ).rejects.toThrow(/admin cannot be a member/)
    await expect(
      db.query('insert into public.app_admins (user_id) values ($1)', [alice]),
    ).rejects.toThrow(/member cannot be an admin/)
  })

  it('cascades from the auth user: deleting an account removes its data', async () => {
    await addPost(alice)
    await asUser(db, alice, 'insert into public.daily_checkins (user_id) values ($1)', [alice])
    await db.query('delete from auth.users where id = $1', [alice])
    for (const table of ['profiles', 'memberships', 'posts', 'daily_checkins']) {
      const { rows } = await db.query(
        `select count(*)::int as n from public.${table} where ${table === 'posts' ? 'author_id' : table === 'profiles' ? 'id' : 'user_id'} = $1`,
        [alice],
      )
      expect(rows[0].n).toBe(0)
    }
  })
})

describe('visitors without a session (anon)', () => {
  it('can read and write no table', async () => {
    for (const table of [
      'profiles',
      'app_admins',
      'memberships',
      'posts',
      'daily_checkins',
      'body_checkins',
      'reactions',
      'comments',
    ]) {
      await expect(asAnon(db, `select * from public.${table}`)).rejects.toThrow(DENIED)
    }
    await expect(
      asAnon(
        db,
        `insert into public.comments (post_id, author_id, body) values (gen_random_uuid(), gen_random_uuid(), 'x')`,
      ),
    ).rejects.toThrow(DENIED)
  })

  it('can call keep_alive and nothing else', async () => {
    const { rows } = await asAnon(db, 'select public.keep_alive() as now')
    expect(rows[0].now).toBeInstanceOf(Date)
    await expect(asAnon(db, 'select public.is_member()')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select public.is_admin()')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select public.ist_today()')).rejects.toThrow(DENIED)
    await expect(asAnon(db, 'select public.admin_admit_member(gen_random_uuid())')).rejects.toThrow(
      DENIED,
    )
  })

  it('holds execute on no function in public except keep_alive', async () => {
    const { rows } = await db.query(`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`)
    expect(rows.map((r) => r.proname)).toEqual(['keep_alive'])
  })

  it('cannot reach the internal trigger functions even when signed in', async () => {
    await expect(asUser(db, alice, 'select public.handle_new_user()')).rejects.toThrow(DENIED)
    await expect(asUser(db, alice, 'select public.create_checkin_post()')).rejects.toThrow(DENIED)
  })
})

describe('storage: the post-photos bucket', () => {
  const upload = (userId, path, bucket = 'post-photos') =>
    asUser(
      db,
      userId,
      'insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3) returning id',
      [bucket, path, userId],
    )

  it('is private, capped at 5 MB, and limited to jpeg, png and webp', async () => {
    const { rows } = await db.query(
      `select public, file_size_limit::int as limit, allowed_mime_types from storage.buckets where id = 'post-photos'`,
    )
    expect(rows).toEqual([
      {
        public: false,
        limit: 5 * 1024 * 1024,
        allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
      },
    ])
  })

  it('lets a member upload only under their own folder', async () => {
    await upload(alice, photoPath(alice))
    await upload(alice, photoPath(alice, 'png'))
    await upload(alice, photoPath(alice, 'webp'))
    await expect(upload(alice, photoPath(bob))).rejects.toThrow(RLS)
    await expect(upload(alice, 'one.jpg')).rejects.toThrow(RLS)
    await expect(upload(alice, `x/${photoPath(alice)}`)).rejects.toThrow(RLS)
  })

  it('refuses uploads from non-members, from the admin, and into other buckets', async () => {
    await expect(upload(carol, photoPath(carol))).rejects.toThrow(RLS)
    await expect(upload(ghost, photoPath(ghost))).rejects.toThrow(RLS)
    await db.exec(`insert into storage.buckets (id, name) values ('other', 'other')`)
    await expect(upload(alice, photoPath(alice), 'other')).rejects.toThrow(RLS)
  })

  it('lets members and the admin read every photo, and non-members none', async () => {
    await upload(alice, photoPath(alice))
    const read = (userId) =>
      rowsAs(db, userId, `select name from storage.objects where bucket_id = 'post-photos'`)
    expect(await read(bob)).toHaveLength(1)
    expect(await read(ghost)).toHaveLength(1)
    expect(await read(carol)).toHaveLength(0)
    await expect(asAnon(db, 'select * from storage.objects')).resolves.toMatchObject({ rows: [] })
  })

  it('lets the owner delete their photo and the admin delete any, not another member', async () => {
    const one = photoPath(alice)
    const two = photoPath(alice)
    await upload(alice, one)
    await upload(alice, two)
    const remove = (userId, name) =>
      asUser(db, userId, 'delete from storage.objects where name = $1', [name])
    expect((await remove(bob, one)).affectedRows).toBe(0)
    expect((await remove(alice, one)).affectedRows).toBe(1)
    expect((await remove(ghost, two)).affectedRows).toBe(1)
  })

  it('has no update policy, so a photo cannot be replaced in place', async () => {
    const name = photoPath(alice)
    await upload(alice, name)
    const result = await asUser(db, alice, 'update storage.objects set name = $2 where name = $1', [
      name,
      photoPath(alice),
    ])
    expect(result.affectedRows).toBe(0)
  })
})
