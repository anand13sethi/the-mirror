// @vitest-environment node
// Tests for paging by "older than the last post seen" and the new indexes
// (20261226125000_feed_paging_and_indexes.sql, D-60). Run against PGlite. All names are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createDatabase, createUser, makeMember, resetData } from './harness.mjs'

let db
let alice

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  await makeMember(db, alice)
})

const indexNames = async (table) =>
  (
    await db.query(
      `select indexname from pg_indexes where schemaname = 'public' and tablename = $1`,
      [table],
    )
  ).rows.map((r) => r.indexname)

describe('indexes', () => {
  it('orders the feed by (created_at, id) and drops the one it replaces', async () => {
    const names = await indexNames('posts')
    expect(names).toContain('posts_feed_idx')
    expect(names).not.toContain('posts_created_at_idx')
    const { rows } = await db.query(
      `select indexdef from pg_indexes where indexname = 'posts_feed_idx'`,
    )
    expect(rows[0].indexdef).toMatch(/\(created_at DESC, id DESC\)/)
  })

  it('has an index for unread notifications and one for notification actors', async () => {
    const { rows } = await db.query(
      `select indexname, indexdef from pg_indexes where tablename = 'notifications'`,
    )
    const unread = rows.find((r) => r.indexname === 'notifications_recipient_unread_idx')
    expect(unread?.indexdef).toMatch(/\(recipient_id\) WHERE \(read_at IS NULL\)/)
    expect(rows.find((r) => r.indexname === 'notifications_actor_id_idx')?.indexdef).toMatch(
      /\(actor_id\)/,
    )
  })
})

describe('paging', () => {
  it('walks the feed by the last post seen, with no gap and no repeat when posts share a time', async () => {
    // Seven posts, five of them with exactly the same time, so only the id breaks the tie.
    for (let i = 0; i < 7; i += 1) {
      await db.query(
        `insert into public.posts (author_id, kind, update_category, body, created_at)
         values ($1, 'update', 'general', $2, $3)`,
        [alice, `post ${i}`, i < 5 ? '2026-12-20T10:00:00.123456Z' : `2026-12-2${i}T10:00:00Z`],
      )
    }
    const page = async (cursor) =>
      (
        await db.query(
          cursor
            ? `select id, created_at::text as created_at from public.posts
               where created_at < $1::timestamptz or (created_at = $1::timestamptz and id < $2)
               order by created_at desc, id desc limit 3`
            : `select id, created_at::text as created_at from public.posts order by created_at desc, id desc limit 3`,
          cursor ? [cursor.created_at, cursor.id] : [],
        )
      ).rows
    const seen = []
    let cursor = null
    for (let i = 0; i < 5; i += 1) {
      const rows = await page(cursor)
      if (rows.length === 0) break
      seen.push(...rows.map((r) => r.id))
      cursor = rows[rows.length - 1]
    }
    const all = (
      await db.query('select id from public.posts order by created_at desc, id desc')
    ).rows.map((r) => r.id)
    expect(seen).toEqual(all)
    expect(new Set(seen).size).toBe(7)
  })
})
