// @vitest-environment node
// Tests for the send-push function's Web Push crypto (supabase/functions/send-push/web-push.ts): the
// VAPID token, the RFC 8291 message encryption, and the request. The encryption test decrypts the
// message with the browser's private key, the way a browser does, so a wrong derivation shows up here.
// Keys are generated fresh in every test; nothing here is a real secret.
import { describe, expect, it } from 'vitest'
import {
  base64urlToBytes,
  buildPushRequest,
  bytesToBase64url,
  encryptPayload,
  sendWebPush,
  vapidAuthorization,
} from '../functions/send-push/web-push.ts'

const encoder = new TextEncoder()
const decoder = new TextDecoder()
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }
const ECDH = { name: 'ECDH', namedCurve: 'P-256' }

/** A VAPID key pair in the form the function reads: base64url public point and scalar. */
async function vapidKeys(subject = 'mailto:owner@example.test') {
  const pair = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify'])
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  return {
    keys: { publicKey: bytesToBase64url(publicRaw), privateKey: jwk.d, subject },
    publicRaw,
    pair,
  }
}

/** A browser's push subscription: its public key and auth secret, as the browser would give them. */
async function browserSubscription(endpoint = 'https://fcm.googleapis.com/fcm/send/abc') {
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveBits'])
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const auth = crypto.getRandomValues(new Uint8Array(16))
  return {
    subscription: {
      endpoint,
      p256dh: bytesToBase64url(publicRaw),
      auth: bytesToBase64url(auth),
    },
    privateKey: pair.privateKey,
    publicRaw,
    auth,
  }
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8),
  )
}

/** Decrypts a body the way a browser does (RFC 8188 / RFC 8291), using the subscription's secrets. */
async function browserDecrypt(body, browser) {
  const salt = body.slice(0, 16)
  const idLength = body[20]
  const serverPublic = body.slice(21, 21 + idLength)
  const ciphertext = body.slice(21 + idLength)
  const serverKey = await crypto.subtle.importKey('raw', serverPublic, ECDH, false, [])
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: serverKey }, browser.privateKey, 256),
  )
  const keyInfo = Uint8Array.from([
    ...encoder.encode('WebPush: info\0'),
    ...browser.publicRaw,
    ...serverPublic,
  ])
  const ikm = await hkdf(browser.auth, shared, keyInfo, 32)
  const contentKey = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)
  const aesKey = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['decrypt'])
  const padded = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aesKey, ciphertext),
  )
  // The last byte is the 0x02 delimiter of the final record.
  return { padded, text: decoder.decode(padded.slice(0, padded.length - 1)) }
}

describe('base64url', () => {
  it('round-trips bytes, with no padding and no + or /', () => {
    const bytes = Uint8Array.from([0, 1, 62, 63, 254, 255, 128])
    const text = bytesToBase64url(bytes)
    expect(text).not.toMatch(/[+/=]/)
    expect(base64urlToBytes(text)).toEqual(bytes)
  })
})

describe('the VAPID token', () => {
  it('is an ES256 token for the endpoint origin, signed by the VAPID private key', async () => {
    const { keys, publicRaw, pair } = await vapidKeys('mailto:owner@example.test')
    const now = Date.UTC(2026, 11, 16, 12, 0, 0)
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', keys, now)

    expect(header.startsWith('vapid t=')).toBe(true)
    expect(header).toContain(`, k=${keys.publicKey}`)
    const token = header.slice('vapid t='.length, header.indexOf(', k='))
    const [headerPart, claimsPart, signaturePart] = token.split('.')
    expect(JSON.parse(decoder.decode(base64urlToBytes(headerPart)))).toEqual({
      typ: 'JWT',
      alg: 'ES256',
    })
    const claims = JSON.parse(decoder.decode(base64urlToBytes(claimsPart)))
    expect(claims.aud).toBe('https://fcm.googleapis.com')
    expect(claims.sub).toBe('mailto:owner@example.test')
    expect(claims.exp).toBe(Math.floor(now / 1000) + 12 * 60 * 60)

    const verifyKey = await crypto.subtle.importKey('raw', publicRaw, ECDSA, false, ['verify'])
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifyKey,
      base64urlToBytes(signaturePart),
      encoder.encode(`${headerPart}.${claimsPart}`),
    )
    expect(valid).toBe(true)
    expect(pair).toBeDefined()
  })

  it('refuses a public key that is not an uncompressed P-256 point', async () => {
    const { keys } = await vapidKeys()
    await expect(
      vapidAuthorization('https://fcm.googleapis.com/x', { ...keys, publicKey: 'AAAA' }),
    ).rejects.toThrow(/uncompressed P-256 point/)
  })

  it('refuses a private key that is not 32 bytes', async () => {
    const { keys } = await vapidKeys()
    await expect(
      vapidAuthorization('https://fcm.googleapis.com/x', { ...keys, privateKey: 'AAAA' }),
    ).rejects.toThrow(/32 bytes/)
  })
})

describe('the encrypted message', () => {
  it('decrypts, for the browser that subscribed, to exactly the message sent', async () => {
    const browser = await browserSubscription()
    const message = JSON.stringify({ title: 'The Mirror', body: 'Your daily check-in is due.' })
    const body = await encryptPayload(encoder.encode(message), browser.subscription)
    const { text } = await browserDecrypt(body, browser)
    expect(text).toBe(message)
  })

  it('lays out the RFC 8188 header: salt, record size 4096, and the server key id', async () => {
    const browser = await browserSubscription()
    const salt = Uint8Array.from({ length: 16 }, (_, i) => i)
    const body = await encryptPayload(encoder.encode('hi'), browser.subscription, { salt })
    expect(body.slice(0, 16)).toEqual(salt)
    expect(Array.from(body.slice(16, 20))).toEqual([0, 0, 16, 0])
    expect(body[20]).toBe(65)
    expect(body[21]).toBe(4)
  })

  it('uses a new key and salt for every message, so two messages never match', async () => {
    const browser = await browserSubscription()
    const first = await encryptPayload(encoder.encode('same'), browser.subscription)
    const second = await encryptPayload(encoder.encode('same'), browser.subscription)
    expect(first).not.toEqual(second)
  })

  it('refuses a subscription key that is not a P-256 point, or an auth secret of the wrong length', async () => {
    const browser = await browserSubscription()
    await expect(
      encryptPayload(encoder.encode('x'), { ...browser.subscription, p256dh: 'AAAA' }),
    ).rejects.toThrow(/uncompressed P-256 point/)
    await expect(
      encryptPayload(encoder.encode('x'), { ...browser.subscription, auth: 'AAAA' }),
    ).rejects.toThrow(/16 bytes/)
  })
})

describe('the request', () => {
  it('builds the headers a push service expects', async () => {
    const browser = await browserSubscription('https://fcm.googleapis.com/fcm/send/1')
    const { keys } = await vapidKeys()
    const request = await buildPushRequest(browser.subscription, { title: 'x' }, keys)
    expect(request.headers['Content-Encoding']).toBe('aes128gcm')
    expect(request.headers['Content-Type']).toBe('application/octet-stream')
    expect(request.headers.TTL).toBe('3600')
    expect(request.headers.Authorization.startsWith('vapid t=')).toBe(true)
    expect(request.body.length).toBeGreaterThan(21 + 65)
  })

  it('posts the message to the endpoint and returns the push service response as it is', async () => {
    const browser = await browserSubscription('https://fcm.googleapis.com/fcm/send/1')
    const { keys } = await vapidKeys()
    const calls = []
    const fakeFetch = async (url, init) => {
      calls.push({ url, init })
      return new Response(null, { status: 201 })
    }
    const response = await sendWebPush(browser.subscription, { title: 'x' }, keys, fakeFetch)
    expect(response.status).toBe(201)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://fcm.googleapis.com/fcm/send/1')
    expect(calls[0].init.method).toBe('POST')
    expect(calls[0].init.headers['Content-Encoding']).toBe('aes128gcm')
    expect(calls[0].init.redirect).toBe('manual')
    expect(calls[0].init.signal).toBeDefined()
  })
})
