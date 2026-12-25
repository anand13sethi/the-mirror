// @vitest-environment node
// The send-push function's address rule (isAllowedPushEndpoint in web-push.ts) and the batch request
// body (request.ts). The database has the same address rule in push_subscriptions_endpoint_host_check;
// push-hardening.test.mjs tests that one with the same lists. Keys are generated fresh and fake.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { idsFrom, MAX_IDS } from '../functions/send-push/request.ts'
import {
  bytesToBase64url,
  isAllowedPushEndpoint,
  PushEndpointError,
  sendWebPush,
  vapidAuthorization,
} from '../functions/send-push/web-push.ts'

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
  'https://user:pass@fcm.googleapis.com/x',
  'https://evil.example/web.push.apple.com/',
  'https://notify.windows.com/x',
  'https://xpush.services.mozilla.com/x',
  'https://web.push.apple.com:8443/x',
  'http://web.push.apple.com/x',
  'not a url',
  '',
]

describe('which push addresses the function sends to', () => {
  it.each(ALLOWED)('allows %s', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(true)
  })

  it.each(REFUSED)('refuses "%s"', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(false)
  })

  it('refuses to send to an address that is not a push service, before any network call', async () => {
    const calls = []
    const fakeFetch = async (url) => {
      calls.push(url)
      return new Response(null, { status: 201 })
    }
    const subscription = { endpoint: 'https://evil.example/x', p256dh: 'k', auth: 'a' }
    const failure = await sendWebPush(subscription, {}, {}, fakeFetch).catch((error) => error)
    expect(failure).toBeInstanceOf(PushEndpointError)
    expect(failure.name).toBe('PushEndpointError')
    expect(calls).toEqual([])
  })
})

describe('the signing key', () => {
  it('is imported once for one run, however many tokens are signed', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ])
    const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
    const keys = {
      publicKey: bytesToBase64url(publicRaw),
      privateKey: jwk.d,
      subject: 'mailto:owner@example.test',
    }
    const original = crypto.subtle.importKey.bind(crypto.subtle)
    let imports = 0
    crypto.subtle.importKey = (...args) => {
      if (args[0] === 'jwk') imports += 1
      return original(...args)
    }
    try {
      await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          vapidAuthorization(`https://fcm.googleapis.com/fcm/send/${i}`, keys),
        ),
      )
    } finally {
      crypto.subtle.importKey = original
    }
    expect(imports).toBe(1)
  })
})

const ID_A = '00000000-0000-4000-8000-00000000000a'
const ID_B = '00000000-0000-4000-8000-00000000000b'

describe('the request body', () => {
  it('reads a list of notification ids', () => {
    expect(idsFrom({ notification_ids: [ID_A, ID_B] })).toEqual([ID_A, ID_B])
  })

  it('still reads the older single id, so a deploy can happen in either order', () => {
    expect(idsFrom({ notification_id: ID_A })).toEqual([ID_A])
  })

  it('drops repeated ids', () => {
    expect(idsFrom({ notification_ids: [ID_A, ID_A, ID_B] })).toEqual([ID_A, ID_B])
  })

  it.each([
    [null],
    ['text'],
    [{}],
    [{ notification_ids: [] }],
    [{ notification_ids: [ID_A, 'not-a-uuid'] }],
    [{ notification_ids: [ID_A, 5] }],
    [{ notification_ids: 'no' }],
    [{ notification_id: 'not-a-uuid' }],
  ])('refuses %j', (body) => {
    expect(() => idsFrom(body)).toThrow()
  })

  it('says how many ids one request may carry, as many as the trigger sends', () => {
    expect(MAX_IDS).toBe(100)
    const trigger = readFileSync(
      join(import.meta.dirname, '..', 'migrations', '20261226110000_push_hardening.sql'),
      'utf8',
    )
    expect(trigger).toContain('chunk * 100 + 1 : (chunk + 1) * 100')
  })
})

describe('the Edge Functions', () => {
  it('use the exact supabase-js version the app uses', () => {
    const root = join(import.meta.dirname, '..', '..')
    const app = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const version = app.dependencies['@supabase/supabase-js']
    for (const name of ['send-push', 'cleanup-photos']) {
      const source = readFileSync(join(root, 'supabase', 'functions', name, 'index.ts'), 'utf8')
      expect(source).toContain(`'npm:@supabase/supabase-js@${version}'`)
    }
  })
})
