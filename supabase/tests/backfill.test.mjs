// @vitest-environment node
// Proves the profile backfill in the core schema migration against accounts that existed BEFORE the
// migration was applied. The normal harness loads the migration onto an empty auth.users, so here the
// migration file is cut at its two marker lines: auth.users is seeded first, the part before the
// backfill runs, then the backfill statement (taken verbatim from the migration file, not copied
// into this test), then the rest of the file.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const here = import.meta.dirname
const migration = readFileSync(
  join(here, '..', 'migrations', '20261215120000_core_schema.sql'),
  'utf8',
)
const BEGIN = '-- backfill-profiles:begin\n'
const END = '-- backfill-profiles:end\n'

function splitMigration() {
  expect(migration.split(BEGIN)).toHaveLength(2)
  expect(migration.split(END)).toHaveLength(2)
  const [head, rest] = migration.split(BEGIN)
  const [backfill, tail] = rest.split(END)
  return { head, backfill, tail }
}

let db
let backfill
const ids = {}

const users = [
  ['named', 'named@example.com', { display_name: '  Dana  ' }],
  ['long', 'long@example.com', { display_name: 'x'.repeat(80) }],
  ['blank', 'blank@example.com', { display_name: ' \t\u00a0\u200b ' }],
  ['missing', 'jane.doe@example.com', {}],
  ['nometa', 'nometa@example.com', null],
  ['notstring', 'notstring@example.com', { display_name: 42 }],
  ['hasprofile', 'hasprofile@example.com', { display_name: 'From metadata' }],
]

const profiles = async () =>
  (await db.query('select id, display_name, created_at from public.profiles order by id')).rows
const nameOf = async (key) =>
  (await db.query('select display_name from public.profiles where id = $1', [ids[key]])).rows[0]
    ?.display_name

beforeAll(async () => {
  db = new PGlite()
  await db.exec(readFileSync(join(here, 'supabase-shim.sql'), 'utf8'))
  // Accounts that exist before the migration: only auth.users exists, so no trigger can run.
  for (const [key, email, meta] of users) {
    ids[key] = (
      await db.query(
        'insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id',
        [email, meta === null ? null : JSON.stringify(meta)],
      )
    ).rows[0].id
  }
  const parts = splitMigration()
  backfill = parts.backfill
  await db.exec(parts.head)
  // One of them already has a profile (with a name that differs from its metadata).
  await db.query(`insert into public.profiles (id, display_name) values ($1, 'Chosen by user')`, [
    ids.hasprofile,
  ])
  expect(await profiles()).toHaveLength(1)
  await db.exec(backfill)
  await db.exec(parts.tail)
})

afterAll(async () => {
  await db.close()
})

describe('profile backfill (accounts that existed before the migration)', () => {
  it('extracts a single insert statement from the migration file', () => {
    expect(backfill.trim().startsWith('insert into public.profiles')).toBe(true)
    expect(backfill.trim().endsWith('on conflict (id) do nothing;')).toBe(true)
  })

  it('gives every existing account exactly one profile', async () => {
    expect(await profiles()).toHaveLength(users.length)
  })

  it('uses the trimmed display_name, cut to 40 characters', async () => {
    expect(await nameOf('named')).toBe('Dana')
    expect(await nameOf('long')).toBe('x'.repeat(40))
  })

  it('uses "Member" for a blank, missing, null or non-string name', async () => {
    for (const key of ['blank', 'missing', 'nometa', 'notstring']) {
      expect(await nameOf(key)).toBe('Member')
    }
  })

  it('leaves an existing profile untouched', async () => {
    expect(await nameOf('hasprofile')).toBe('Chosen by user')
  })

  it('never puts an email in a display name', async () => {
    for (const row of await profiles()) {
      expect(row.display_name).not.toContain('@')
    }
    for (const [key, email] of users) {
      expect(await nameOf(key)).not.toBe(email)
      expect(await nameOf(key)).not.toBe(email.split('@')[0])
    }
  })

  it('changes nothing when run a second time', async () => {
    const before = await profiles()
    await db.exec(backfill)
    expect(await profiles()).toEqual(before)
  })

  // Keep this test last: it drops the trigger from the shared database.
  it('does not depend on the trigger: it still fills profiles after the trigger is dropped', async () => {
    await db.exec('drop trigger on_auth_user_created on auth.users')
    const { rows } = await db.query(
      `insert into auth.users (email, raw_user_meta_data) values ('late@example.com', '{"display_name":" Late "}'::jsonb) returning id`,
    )
    expect(
      (await db.query('select 1 from public.profiles where id = $1', [rows[0].id])).rows,
    ).toEqual([])
    await db.exec(backfill)
    const profile = await db.query('select display_name from public.profiles where id = $1', [
      rows[0].id,
    ])
    expect(profile.rows[0].display_name).toBe('Late')
  })
})
