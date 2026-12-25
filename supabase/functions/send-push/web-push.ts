// Web Push for the send-push Edge Function: VAPID authorization (RFC 8292) and message encryption
// (RFC 8291, which uses RFC 8188's aes128gcm). WebCrypto only, so it runs the same in Deno and in the
// Node test runner, with no npm dependency.
//
// Keys are base64url strings, as the browser and `npx web-push generate-vapid-keys` print them: the
// public key is the 65-byte uncompressed P-256 point (starts with "B"), the private key is the 32-byte
// scalar.

export type PushSubscription = {
  endpoint: string
  /** The browser's public key (65-byte uncompressed P-256 point, base64url). */
  p256dh: string
  /** The browser's 16-byte auth secret (base64url). */
  auth: string
}

export type VapidKeys = {
  publicKey: string
  privateKey: string
  /** A contact the push services can use, `mailto:` or `https:`. */
  subject: string
}

const encoder = new TextEncoder()
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' } as const
const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const
/** Lifetime of one VAPID token. Push services accept up to 24 hours; a shorter one limits replay. */
const VAPID_LIFETIME_SECONDS = 12 * 60 * 60
/** The record size of the encrypted body. One record is enough for a short notification. */
const RECORD_SIZE = 4096

export function base64urlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

export function bytesToBase64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key,
    length * 8,
  )
  return new Uint8Array(bits)
}

function assertUncompressedPoint(bytes: Uint8Array, what: string) {
  if (bytes.length !== 65 || bytes[0] !== 4) {
    throw new Error(`${what} is not an uncompressed P-256 point`)
  }
}

/** The imported signing key of each VapidKeys object, so one run imports its key once, not per device. */
const signingKeys = new WeakMap<VapidKeys, Promise<CryptoKey>>()

/** Imports the VAPID key pair for signing. The public key supplies x and y; the private key is d. */
function importSigningKey(keys: VapidKeys): Promise<CryptoKey> {
  let key = signingKeys.get(keys)
  if (!key) {
    key = importSigningKeyUncached(keys)
    signingKeys.set(keys, key)
    // A key that failed to import is not remembered: the next call tries again and reports it.
    key.catch(() => signingKeys.delete(keys))
  }
  return key
}

async function importSigningKeyUncached(keys: VapidKeys): Promise<CryptoKey> {
  const publicBytes = base64urlToBytes(keys.publicKey)
  assertUncompressedPoint(publicBytes, 'the VAPID public key')
  const privateBytes = base64urlToBytes(keys.privateKey)
  if (privateBytes.length !== 32) throw new Error('the VAPID private key is not 32 bytes')
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: bytesToBase64url(publicBytes.slice(1, 33)),
      y: bytesToBase64url(publicBytes.slice(33, 65)),
      d: keys.privateKey,
      ext: true,
      key_ops: ['sign'],
    },
    ECDSA,
    false,
    ['sign'],
  )
}

/**
 * The value of the Authorization header that proves this server may push to `endpoint`: a signed
 * token for the endpoint's origin, plus the public key.
 */
export async function vapidAuthorization(
  endpoint: string,
  keys: VapidKeys,
  nowMilliseconds = Date.now(),
): Promise<string> {
  const header = bytesToBase64url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = bytesToBase64url(
    encoder.encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(nowMilliseconds / 1000) + VAPID_LIFETIME_SECONDS,
        sub: keys.subject,
      }),
    ),
  )
  const signingInput = `${header}.${claims}`
  const key = await importSigningKey(keys)
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(signingInput)),
  )
  return `vapid t=${signingInput}.${bytesToBase64url(signature)}, k=${keys.publicKey}`
}

export type EncryptOptions = {
  /** Fixed for tests. Random when omitted. */
  salt?: Uint8Array
  /** A fixed server key pair for tests. A new one when omitted. */
  serverKeys?: CryptoKeyPair
}

/**
 * Encrypts `plaintext` for one subscription (RFC 8291). The result is the request body, and the
 * request must be sent with `Content-Encoding: aes128gcm`.
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  subscription: PushSubscription,
  options: EncryptOptions = {},
): Promise<Uint8Array> {
  const clientPublic = base64urlToBytes(subscription.p256dh)
  assertUncompressedPoint(clientPublic, 'the subscription key')
  const authSecret = base64urlToBytes(subscription.auth)
  if (authSecret.length !== 16) throw new Error('the subscription auth secret is not 16 bytes')

  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const serverKeys =
    options.serverKeys ?? (await crypto.subtle.generateKey(ECDH, true, ['deriveBits']))
  const serverPublic = new Uint8Array(await crypto.subtle.exportKey('raw', serverKeys.publicKey))

  const clientKey = await crypto.subtle.importKey('raw', clientPublic, ECDH, false, [])
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: clientKey }, serverKeys.privateKey, 256),
  )

  // RFC 8291 section 3.3: the auth secret salts the shared secret, bound to both public keys.
  const keyInfo = concat(encoder.encode('WebPush: info\0'), clientPublic, serverPublic)
  const ikm = await hkdf(authSecret, sharedSecret, keyInfo, 32)
  // RFC 8188 section 2.2 and 2.3: the content key and the nonce.
  const contentKey = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)

  // One record: the message, then the delimiter 0x02 that marks the last record. No extra padding.
  const aesKey = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt'])
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      aesKey,
      concat(plaintext, new Uint8Array([2])),
    ),
  )

  // RFC 8188 section 2.1: salt, record size, key id length and key id (the server public key), then
  // the record.
  const recordSize = new Uint8Array([0, 0, RECORD_SIZE >> 8, RECORD_SIZE & 0xff])
  return concat(salt, recordSize, new Uint8Array([serverPublic.length]), serverPublic, ciphertext)
}

/** The headers and body for one push message to one subscription. */
export async function buildPushRequest(
  subscription: PushSubscription,
  message: unknown,
  keys: VapidKeys,
  ttlSeconds = 3600,
): Promise<{ headers: Record<string, string>; body: Uint8Array }> {
  const body = await encryptPayload(encoder.encode(JSON.stringify(message)), subscription)
  return {
    headers: {
      Authorization: await vapidAuthorization(subscription.endpoint, keys),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttlSeconds),
      Urgency: 'normal',
    },
    body,
  }
}

/** The hosts of the push services: Apple, Google, Mozilla and Microsoft. */
const PUSH_HOSTS = [
  /^web\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^([a-z0-9-]+\.)+push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
]

/**
 * Whether an endpoint is an https address on a real push service. The endpoint comes from a browser a
 * member controls, so the function only sends to these hosts. The database has the same rule in
 * push_subscriptions_endpoint_host_check (20261226110000_push_hardening.sql); change both together.
 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return false
  // An explicit :443 is the default port and reads as no port.
  if (url.port !== '') return false
  return PUSH_HOSTS.some((host) => host.test(url.hostname))
}

/** Thrown for an endpoint that is not on a push service. Its name is all the logs carry. */
export class PushEndpointError extends Error {
  constructor() {
    super('the push endpoint is not on a known push service')
    this.name = 'PushEndpointError'
  }
}

/** A push service that answers slowly must not hold up the other devices. */
const PUSH_TIMEOUT_MS = 10_000

/** Sends one push message to one subscription and returns the push service's response as it is. */
export async function sendWebPush(
  subscription: PushSubscription,
  message: unknown,
  keys: VapidKeys,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  if (!isAllowedPushEndpoint(subscription.endpoint)) throw new PushEndpointError()
  const request = await buildPushRequest(subscription, message, keys)
  return fetchImpl(subscription.endpoint, {
    method: 'POST',
    headers: request.headers,
    body: request.body,
    // The endpoint is the address the browser gave us. A redirect is not followed.
    redirect: 'manual',
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  })
}
