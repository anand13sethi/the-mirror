// @vitest-environment node
// Tests for 20261226110000_push_hardening.sql: only real push services are accepted as a push address,
// and the trigger sends one request for everything one statement wrote. PGlite has no pg_net or Vault,
// so these tests create small stand-ins for the two (a `net.http_post` that records its arguments and a
// `vault.decrypted_secrets` view) before the trigger runs. Names and endpoints are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asUser, createDatabase, createUser, makeMember, resetData } from './harness.mjs'

const KEYS = { p256dh: 'BFakeKeyForTests', auth: 'fakeAuthSecret' }

const ALLOWED = [
  'https://web.push.apple.com/QFakeToken',
  'https://fcm.googleapis.com/fcm/send/fake-token',
  'https://updates.push.services.mozilla.com/wpush/v2/fake-token',
  'https://wns2-par02p.notify.windows.com/w/?token=fake',
  'https://FCM.googleapis.com:443/fcm/send/fake-token',
]

const REFUSED = [
  'https://push.example.test/send/device-a',
  'https://fcm.googleapis.com.evil.example/fcm/send/x',
  'https://web.push.apple.com@evil.example/x',
  'https://evil.example/web.push.apple.com/',
  'https://notify.windows.com/x',
  'https://xpush.services.mozilla.com/x',
  'https://web.push.apple.com:8443/x',
  'http://web.push.apple.com/x',
]

let db
let alice
let bob
let cara

beforeAll(async () => {
  db = await createDatabase()
  // Stand-ins for what Supabase provides, so the trigger's real code path runs.
  await db.exec(`
    create schema net;
    create table public.test_http_calls (url text, headers jsonb, body jsonb, timeout integer);
    create function net.http_post(
      url text, body jsonb default '{}', params jsonb default '{}',
      headers jsonb default '{}', timeout_milliseconds integer default 5000
    ) returns bigint language sql as $$
      insert into public.test_http_calls values (url, headers, body, timeout_milliseconds) returning 1::bigint
    $$;
    create schema vault;
    create view vault.decrypted_secrets as
      select 'push_function_url'::text as name, 'https://functions.example.test/send-push'::text as decrypted_secret
      union all select 'push_secret', 'fake-shared-secret';
  `)
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  await db.query('delete from public.push_subscriptions')
  await db.query('delete from public.test_http_calls')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  cara = await createUser(db, { name: 'Cara', email: 'cara.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
  await makeMember(db, cara)
})

const save = (userId, endpoint) =>
  asUser(db, userId, 'select public.save_push_subscription($1, $2, $3)', [
    endpoint,
    KEYS.p256dh,
    KEYS.auth,
  ])

const calls = async () => (await db.query('select * from public.test_http_calls')).rows

describe('push addresses', () => {
  it.each(ALLOWED)('accepts %s', async (endpoint) => {
    await save(alice, endpoint)
    const { rows } = await db.query('select endpoint from public.push_subscriptions')
    expect(rows).toEqual([{ endpoint }])
  })

  it.each(REFUSED)('refuses %s', async (endpoint) => {
    await expect(save(alice, endpoint)).rejects.toThrow(/push_subscriptions_endpoint/)
    expect(await db.query('select 1 from public.push_subscriptions')).toMatchObject({ rows: [] })
  })

  it('keeps the host rule in the table, not only in the function', async () => {
    await expect(
      db.query(
        `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
         values ($1, 'https://evil.example/x', 'k', 'a')`,
        [alice],
      ),
    ).rejects.toThrow(/push_subscriptions_endpoint_host_check/)
  })
})

describe('the push trigger', () => {
  it('sends one request with every notification id one statement wrote', async () => {
    await save(alice, ALLOWED[0])
    await save(bob, ALLOWED[1])
    await db.query(`insert into public.notifications (recipient_id, kind)
      select m.user_id, 'weekly_report' from public.memberships m`)
    const sent = await calls()
    expect(sent).toHaveLength(1)
    expect(sent[0].url).toBe('https://functions.example.test/send-push')
    expect(sent[0].headers['x-push-secret']).toBe('fake-shared-secret')
    expect(sent[0].timeout).toBe(30000)
    const { rows: written } = await db.query(
      'select id from public.notifications where recipient_id in ($1, $2)',
      [alice, bob],
    )
    expect(sent[0].body.notification_ids.sort()).toEqual(written.map((row) => row.id).sort())
  })

  it('leaves out recipients with no device, and sends nothing when no one has one', async () => {
    await db.query(
      `insert into public.notifications (recipient_id, kind) values ($1, 'weekly_report')`,
      [cara],
    )
    expect(await calls()).toEqual([])
    await save(alice, ALLOWED[0])
    await db.query(`insert into public.notifications (recipient_id, kind)
      select m.user_id, 'weekly_report' from public.memberships m`)
    const sent = await calls()
    expect(sent).toHaveLength(1)
    expect(sent[0].body.notification_ids).toHaveLength(1)
  })

  it('splits a very large statement into requests of at most a hundred ids', async () => {
    await save(alice, ALLOWED[0])
    await db.query(
      `insert into public.notifications (recipient_id, kind)
       select $1, 'checkin_reminder' from generate_series(1, 230)`,
      [alice],
    )
    const sizes = (await calls())
      .map((row) => row.body.notification_ids.length)
      .sort((a, b) => b - a)
    expect(sizes).toEqual([100, 100, 30])
  })

  it('does not call again when a notification is only updated (a merged comment)', async () => {
    await save(alice, ALLOWED[0])
    await db.query(
      `insert into public.notifications (recipient_id, kind) values ($1, 'weekly_report')`,
      [alice],
    )
    await db.query('update public.notifications set created_at = now()')
    expect(await calls()).toHaveLength(1)
  })

  it('still writes the notifications when the call fails', async () => {
    await save(alice, ALLOWED[0])
    await db.exec(`create or replace function net.http_post(
      url text, body jsonb default '{}', params jsonb default '{}',
      headers jsonb default '{}', timeout_milliseconds integer default 5000
    ) returns bigint language plpgsql as $$ begin raise exception 'network down'; end $$;`)
    try {
      await db.query(
        `insert into public.notifications (recipient_id, kind) values ($1, 'weekly_report')`,
        [alice],
      )
      const { rows } = await db.query('select count(*)::int as n from public.notifications')
      expect(rows[0].n).toBe(1)
    } finally {
      await db.exec(`create or replace function net.http_post(
        url text, body jsonb default '{}', params jsonb default '{}',
        headers jsonb default '{}', timeout_milliseconds integer default 5000
      ) returns bigint language sql as $$
        insert into public.test_http_calls values (url, headers, body, timeout_milliseconds) returning 1::bigint
      $$;`)
    }
  })
})
