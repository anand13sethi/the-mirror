// Test harness for the RLS tests: an in-memory Postgres (PGlite) with the Supabase shim and every
// migration in supabase/migrations loaded in order, plus helpers to run SQL as a given user the way
// PostgREST does (`set local role` plus `request.jwt.claims`, inside one transaction per call).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

const here = import.meta.dirname
const migrationsDir = join(here, '..', 'migrations')

export function migrationFiles() {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
}

export async function createDatabase() {
  const db = new PGlite()
  await db.exec(readFileSync(join(here, 'supabase-shim.sql'), 'utf8'))
  for (const file of migrationFiles()) {
    await db.exec(readFileSync(join(migrationsDir, file), 'utf8'))
  }
  return db
}

/** Empties every table the tests write to (as the superuser) so each test starts clean. */
export async function resetData(db) {
  await db.exec('truncate auth.users, storage.objects cascade')
}

async function runAs(db, role, claims, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`)
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
    return tx.query(sql, params)
  })
}

/** Runs one statement as a signed-in user (role `authenticated`). Throws on any error. */
export function asUser(db, userId, sql, params) {
  return runAs(db, 'authenticated', { sub: userId, role: 'authenticated' }, sql, params)
}

/** Runs one statement as a visitor with no session (role `anon`). */
export function asAnon(db, sql, params) {
  return runAs(db, 'anon', { role: 'anon' }, sql, params)
}

/** Rows returned by a statement run as a user. */
export async function rowsAs(db, userId, sql, params) {
  return (await asUser(db, userId, sql, params)).rows
}

let counter = 0

/** Creates an auth user (the trigger creates the profile). Returns its id. */
export async function createUser(db, { name, email, metadata } = {}) {
  counter += 1
  const address = email ?? `user${counter}@example.com`
  const meta = metadata ?? (name === undefined ? {} : { display_name: name })
  const result = await db.query(
    'insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id',
    [address, JSON.stringify(meta)],
  )
  return result.rows[0].id
}

/** Superuser shortcuts for seeding. */
export async function makeMember(db, userId) {
  await db.query('insert into public.memberships (user_id) values ($1)', [userId])
}

export async function makeAdmin(db, userId) {
  await db.query('insert into public.app_admins (user_id) values ($1)', [userId])
}
