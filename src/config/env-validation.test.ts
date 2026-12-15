import { describe, expect, it } from 'vitest'
import {
  assertNoSecretsInEnv,
  findSecretVariables,
  looksLikeSecret,
  parseEnv,
  parseVapidPublicKey,
} from '@/config/env-validation'

// Obviously fake values. The "secret" ones are fake too: they only have the right shape.
const URL_OK = 'https://example.supabase.co'
const KEY_OK = 'sb_publishable_FAKE-not-a-real-key_0000'

function base64url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function fakeJwt(payload: Record<string, unknown>): string {
  return `${base64url('{"alg":"HS256","typ":"JWT"}')}.${base64url(JSON.stringify(payload))}.fake-signature`
}
const SERVICE_ROLE_JWT = fakeJwt({ role: 'service_role', ref: 'fake' })
const ANON_JWT = fakeJwt({ role: 'anon', ref: 'fake' })
const SECRET_KEY = 'sb_secret_FAKE-not-a-real-key_0000'

const env = (url?: unknown, key?: unknown) => ({
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: key,
})

describe('parseEnv', () => {
  it('accepts a valid URL and publishable key', () => {
    expect(parseEnv(env(URL_OK, KEY_OK))).toEqual({
      configured: true,
      supabaseUrl: URL_OK,
      supabasePublishableKey: KEY_OK,
    })
  })

  it('trims surrounding whitespace', () => {
    expect(parseEnv(env(`  ${URL_OK}\n`, ` ${KEY_OK} `))).toMatchObject({ configured: true })
  })

  it.each([
    ['http://localhost:54321'],
    ['http://127.0.0.1:54321'],
    ['http://[::1]:54321'],
    ['https://example.supabase.co/'],
  ])('accepts %s as a URL', (url) => {
    expect(parseEnv(env(url, KEY_OK))).toMatchObject({ configured: true })
  })

  it('reports both variables as missing when nothing is set (without throwing)', () => {
    expect(parseEnv({})).toEqual({
      configured: false,
      reason: 'missing',
      variables: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'],
    })
  })

  it('treats empty and non-string values as missing', () => {
    expect(parseEnv(env('', '   '))).toMatchObject({ reason: 'missing' })
    expect(parseEnv(env(undefined, 42))).toMatchObject({ reason: 'missing' })
  })

  it('names only the missing variable when one is set', () => {
    expect(parseEnv(env(URL_OK, undefined))).toEqual({
      configured: false,
      reason: 'missing',
      variables: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
    })
    expect(parseEnv(env(undefined, KEY_OK))).toEqual({
      configured: false,
      reason: 'missing',
      variables: ['VITE_SUPABASE_URL'],
    })
  })

  it.each([
    ['not a url'],
    ['example.supabase.co'],
    ['ftp://example.supabase.co'],
    ['http://example.supabase.co'], // plain http is only for localhost
    ['http://localhost.evil.example'],
    ['https://user:pass@example.supabase.co'],
    ['https://example.supabase.co/rest/v1'],
    ['https://example.supabase.co/?x=1'],
  ])('rejects the URL %s as invalid', (url) => {
    expect(parseEnv(env(url, KEY_OK))).toEqual({
      configured: false,
      reason: 'invalid',
      variables: ['VITE_SUPABASE_URL'],
    })
  })

  it.each([['publishable_nope'], ['sb_publishable_'], ['sb_publishable_has space'], ['abc123']])(
    'rejects the key %s as invalid',
    (key) => {
      expect(parseEnv(env(URL_OK, key))).toEqual({
        configured: false,
        reason: 'invalid',
        variables: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
      })
    },
  )

  it('does not accept a legacy anon JWT (wrong format, not a secret)', () => {
    expect(parseEnv(env(URL_OK, ANON_JWT))).toEqual({
      configured: false,
      reason: 'invalid',
      variables: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
    })
  })

  it('names both variables when both are invalid', () => {
    expect(parseEnv(env('nope', 'nope'))).toMatchObject({
      reason: 'invalid',
      variables: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'],
    })
  })

  it('reports invalid, not missing, when one value is bad and the other is absent', () => {
    expect(parseEnv(env('nope', undefined))).toMatchObject({
      reason: 'invalid',
      variables: ['VITE_SUPABASE_URL'],
    })
  })

  it.each([
    ['an sb_secret_ key', SECRET_KEY],
    ['a service_role JWT', SERVICE_ROLE_JWT],
  ])('refuses %s as a distinct "secret" state', (_label, secret) => {
    expect(parseEnv(env(URL_OK, secret))).toEqual({
      configured: false,
      reason: 'secret',
      variables: ['VITE_SUPABASE_PUBLISHABLE_KEY'],
    })
  })

  it('never echoes a secret (or any value) in the result', () => {
    for (const secret of [SECRET_KEY, SERVICE_ROLE_JWT]) {
      const serialised = JSON.stringify(parseEnv(env(URL_OK, secret)))
      expect(serialised).not.toContain(secret)
      expect(serialised).not.toContain('sb_secret_')
    }
    const invalid = JSON.stringify(parseEnv(env('https://secret-looking.example/path', KEY_OK)))
    expect(invalid).not.toContain('secret-looking')
  })

  it('spots a secret even when it is pasted into the URL variable, and ranks it above other problems', () => {
    expect(parseEnv(env(SECRET_KEY, 'nope'))).toEqual({
      configured: false,
      reason: 'secret',
      variables: ['VITE_SUPABASE_URL'],
    })
  })
})

describe('looksLikeSecret', () => {
  it('is false for publishable keys, anon JWTs and garbage', () => {
    expect(looksLikeSecret(KEY_OK)).toBe(false)
    expect(looksLikeSecret(ANON_JWT)).toBe(false)
    expect(looksLikeSecret('a.b.c')).toBe(false)
    expect(looksLikeSecret('%%%.%%%.%%%')).toBe(false)
    expect(looksLikeSecret(`x.${base64url('[1,2]')}.y`)).toBe(false)
    expect(looksLikeSecret(`x.${base64url('not json')}.y`)).toBe(false)
  })
})

describe('build-time secret guard', () => {
  it('finds nothing in an empty, missing or clean environment', () => {
    expect(findSecretVariables({})).toEqual([])
    expect(findSecretVariables(env('', ''))).toEqual([])
    expect(findSecretVariables(env(URL_OK, KEY_OK))).toEqual([])
    expect(() => assertNoSecretsInEnv({})).not.toThrow()
    expect(() => assertNoSecretsInEnv(env(URL_OK, KEY_OK))).not.toThrow()
  })

  it('does not flag an anon JWT (wrong format, not a secret)', () => {
    expect(findSecretVariables(env(URL_OK, ANON_JWT))).toEqual([])
  })

  it.each([
    ['an sb_secret_ key', SECRET_KEY],
    ['a service_role JWT', SERVICE_ROLE_JWT],
  ])('throws for %s, naming the variable but not the value', (_label, secret) => {
    const run = () => assertNoSecretsInEnv(env(URL_OK, secret))
    expect(run).toThrow(/VITE_SUPABASE_PUBLISHABLE_KEY/)
    try {
      run()
    } catch (error) {
      const message = (error as Error).message
      expect(message).not.toContain(secret)
      expect(message).not.toContain('FAKE-not-a-real-key')
    }
  })

  it('checks every VITE_* variable, not just the two the app reads', () => {
    expect(
      findSecretVariables({ VITE_SOMETHING_ELSE: SECRET_KEY, VITE_SUPABASE_URL: URL_OK }),
    ).toEqual(['VITE_SOMETHING_ELSE'])
  })

  it('ignores variables without the VITE_ prefix (they are not exposed to the bundle)', () => {
    expect(findSecretVariables({ SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_JWT })).toEqual([])
  })
})

describe('VAPID public key', () => {
  // A real-shaped public key: 65 bytes, base64url, starting with "B" (uncompressed point). Fake bytes.
  const PUBLIC_KEY = `B${'A'.repeat(86)}`
  // A private key is 32 bytes: 43 characters. Fake value.
  const PRIVATE_KEY = 'q'.repeat(43)

  it('accepts the public key shape and ignores anything else', () => {
    expect(parseVapidPublicKey(PUBLIC_KEY)).toBe(PUBLIC_KEY)
    expect(parseVapidPublicKey(`  ${PUBLIC_KEY}  `)).toBe(PUBLIC_KEY)
    expect(parseVapidPublicKey(PRIVATE_KEY)).toBeUndefined()
    expect(parseVapidPublicKey('')).toBeUndefined()
    expect(parseVapidPublicKey(undefined)).toBeUndefined()
  })

  it('fails the build guard when the VAPID variable holds anything but a public key', () => {
    expect(findSecretVariables({ VITE_VAPID_PUBLIC_KEY: PUBLIC_KEY })).toEqual([])
    expect(findSecretVariables({ VITE_VAPID_PUBLIC_KEY: PRIVATE_KEY })).toEqual([
      'VITE_VAPID_PUBLIC_KEY',
    ])
  })

  it('leaves the variable out of the guard when it is empty', () => {
    expect(findSecretVariables({ VITE_VAPID_PUBLIC_KEY: '   ' })).toEqual([])
  })
})
