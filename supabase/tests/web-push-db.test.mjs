// @vitest-environment node
// Tests for the web push migration (20261216130000_web_push.sql): saving and removing a browser's
// subscription, who may do it, and that clients cannot read the table. PGlite has no pg_net or Vault,
// so the trigger's delivery is skipped here by design; the test checks that a notification is still
// written when a device is subscribed. Names and endpoints are fake.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asUser, createDatabase, createUser, makeMember, resetData, rowsAs } from './harness.mjs'

const PERMISSION = /permission denied/
const ENDPOINT_A = 'https://fcm.googleapis.com/fcm/send/device-a'
const ENDPOINT_B = 'https://fcm.googleapis.com/fcm/send/device-b'
const KEYS = { p256dh: 'BFakeKeyForTests', auth: 'fakeAuthSecret' }

let db
let alice
let bob
let outsider

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  await db.query('delete from public.push_subscriptions')
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  bob = await createUser(db, { name: 'Bob', email: 'bob.fake@example.test' })
  outsider = await createUser(db, { name: 'Outsider', email: 'outsider.fake@example.test' })
  await makeMember(db, alice)
  await makeMember(db, bob)
})

const save = (userId, endpoint) =>
  asUser(db, userId, 'select public.save_push_subscription($1, $2, $3)', [
    endpoint,
    KEYS.p256dh,
    KEYS.auth,
  ])

const rows = async () =>
  (await db.query('select user_id, endpoint from public.push_subscriptions order by endpoint')).rows

describe('saving a browser', () => {
  it('saves this browser for the caller', async () => {
    await save(alice, ENDPOINT_A)
    expect(await rows()).toEqual([{ user_id: alice, endpoint: ENDPOINT_A }])
  })

  it('refuses a signed-in person who is not a member', async () => {
    await expect(save(outsider, ENDPOINT_A)).rejects.toThrow(/only a member/)
    expect(await rows()).toEqual([])
  })

  it('refuses a signed-out visitor', async () => {
    await expect(
      db.query('select public.save_push_subscription($1, $2, $3)', [
        ENDPOINT_A,
        KEYS.p256dh,
        KEYS.auth,
      ]),
    ).rejects.toThrow()
    expect(await rows()).toEqual([])
  })

  it('moves a browser to the new signed-in person, and keeps one row for it', async () => {
    await save(alice, ENDPOINT_A)
    await save(bob, ENDPOINT_A)
    expect(await rows()).toEqual([{ user_id: bob, endpoint: ENDPOINT_A }])
  })

  it('refuses an endpoint that is not https, or one that is too long', async () => {
    await expect(save(alice, 'http://push.example.test/send/x')).rejects.toThrow(
      /push_subscriptions_endpoint_check/,
    )
    await expect(save(alice, `https://fcm.googleapis.com/${'x'.repeat(2100)}`)).rejects.toThrow(
      /push_subscriptions_endpoint_check/,
    )
  })
})

describe('removing a browser', () => {
  it('removes only the caller’s own browser', async () => {
    await save(alice, ENDPOINT_A)
    await save(bob, ENDPOINT_B)
    // Alice names Bob's browser: nothing changes, because it is not hers.
    await asUser(db, alice, 'select public.remove_push_subscription($1)', [ENDPOINT_B])
    expect(await rows()).toEqual([
      { user_id: alice, endpoint: ENDPOINT_A },
      { user_id: bob, endpoint: ENDPOINT_B },
    ])
    await asUser(db, alice, 'select public.remove_push_subscription($1)', [ENDPOINT_A])
    expect(await rows()).toEqual([{ user_id: bob, endpoint: ENDPOINT_B }])
  })

  it('lets a former member remove their own browser', async () => {
    await save(alice, ENDPOINT_A)
    await db.query('delete from public.memberships where user_id = $1', [alice])
    await asUser(db, alice, 'select public.remove_push_subscription($1)', [ENDPOINT_A])
    expect(await rows()).toEqual([])
  })
})

describe('who can read the table', () => {
  it('lets no signed-in person read the table, even their own rows', async () => {
    await save(alice, ENDPOINT_A)
    await expect(
      rowsAs(db, alice, 'select endpoint from public.push_subscriptions'),
    ).rejects.toThrow(PERMISSION)
  })

  it('gives the table no client grant at all', async () => {
    const { rows: grants } = await db.query(
      `select grantee from information_schema.role_table_grants
       where table_name = 'push_subscriptions' and grantee in ('anon', 'authenticated')`,
    )
    expect(grants).toEqual([])
  })
})

describe('notifications while a browser is subscribed', () => {
  it('still writes the in-app notification (push is skipped without pg_net and Vault)', async () => {
    await save(alice, ENDPOINT_A)
    await db.query(
      `insert into public.notifications (recipient_id, kind) values ($1, 'checkin_reminder')`,
      [alice],
    )
    const { rows: written } = await db.query(
      'select count(*)::int as n from public.notifications where recipient_id = $1',
      [alice],
    )
    expect(written[0].n).toBe(1)
  })
})

describe('the device limit', () => {
  it('allows ten browsers, refuses an eleventh, and still allows saving one of the ten again', async () => {
    const endpoints = Array.from(
      { length: 10 },
      (_, i) => `https://fcm.googleapis.com/fcm/send/limit-${i}`,
    )
    for (const endpoint of endpoints) await save(alice, endpoint)
    await expect(save(alice, 'https://fcm.googleapis.com/fcm/send/limit-10')).rejects.toThrow(
      /too many devices/,
    )
    await save(alice, endpoints[3])
    expect(await rows()).toHaveLength(10)
  })

  it("does not count another member's browsers against the caller", async () => {
    for (let i = 0; i < 10; i += 1) await save(bob, `https://fcm.googleapis.com/fcm/send/bob-${i}`)
    await save(alice, ENDPOINT_A)
    expect((await rows()).filter((row) => row.user_id === alice)).toHaveLength(1)
  })
})
