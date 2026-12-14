import { describe, expect, it } from 'vitest'
import { authPath, DEFAULT_NEXT, safeNext } from '@/lib/safe-next'

const HOSTILE = [
  '//a.test',
  '///a.test',
  '////a.test',
  '/\\a.test',
  '/%2f%2fa.test',
  '/%2F/a.test',
  'https://a.test',
  '/.//a.test',
  '/..//a.test',
  '/././/a.test',
  '/%2e//a.test',
  '/%2E//a.test',
  '/%2e%2e//a.test',
  '/%2E%2E//a.test',
  '/%2e%2E//a.test',
  '/a/..//a.test',
  '/a/%2e%2e//a.test',
  '/a/b/../..//a.test',
  '/a/./..//a.test',
  '/a%2f..%2f%2fa.test',
  '/%252e%252e//a.test',
  '/a/.%2e//a.test',
  '/.\t/a.test',
  '/.\n/a.test',
  '/\t/a.test',
  '/\n/a.test',
  '/a//..//a.test',
  '/a///b',
  '//',
  '/.',
  '/..',
  '/./',
  '/a/..',
  '/a/../',
  '/a/../login',
  '/a/../register/',
  '/./login',
  '/%2e/login',
  '/a/%2e%2e/LOGIN',
  '/login/.',
  '/login/./',
  '/login//',
  '/login?next=/x',
  '/login#x',
  '/register/../login',
  '/group/../../../login',
  '/group',
  '/group/./a/../b?x=//y#//z',
  '/a%2fb',
  '/%2e',
  '/%2e%2e',
  '/%2e%2e/',
  '/?next=//evil.com',
  '/#//evil.com',
]

describe('safeNext', () => {
  it.each([
    ['/group', '/group'],
    ['/progress?tab=vanity', '/progress?tab=vanity'],
    ['/profile#top', '/profile#top'],
    ['/home', '/home'],
    ['/', '/'],
    ['/group/a%20b', '/group/a%20b'],
    ['/loginish', '/loginish'],
    ['/a/../group', '/group'],
  ])('accepts %s', (input, expected) => {
    expect(safeNext(input)).toBe(expected)
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['empty', ''],
    ['no leading slash', 'group'],
    ['absolute https URL', 'https://evil.example/path'],
    ['absolute http URL', 'http://evil.example'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['data scheme', 'data:text/html,<script>alert(1)</script>'],
    ['protocol-relative', '//evil.example'],
    ['protocol-relative with path', '//evil.example/home'],
    ['slash backslash', '/\\evil.example'],
    ['backslash', '\\evil.example'],
    ['backslash slash', '\\/evil.example'],
    ['leading space', ' /group'],
    ['newline', '/group\nSet-Cookie: x=1'],
    ['carriage return', '/group\r\n'],
    ['tab inside', '/gro\tup'],
    ['null byte', '/group\u0000'],
    ['encoded protocol-relative', '/%2f%2fevil.example'],
    ['encoded slashes after slash', '/%2Fevil.example'],
    ['fully encoded protocol-relative', '%2f%2fevil.example'],
    ['double-encoded protocol-relative', '/%252f%252fevil.example'],
    ['encoded backslash', '/%5cevil.example'],
    ['encoded newline', '/group%0d%0aX: y'],
    ['malformed encoding', '/%E0%A4%A'],
    ['/login', '/login'],
    ['/login with query', '/login?next=/group'],
    ['/login with trailing slash', '/login/'],
    ['/LOGIN mixed case', '/LoGiN'],
    ['/register', '/register'],
    ['encoded /login', '/%6cogin'],
    ['dot segments to /login', '/group/../login'],
    ['encoded dot segments to /register', '/group/%2e%2e/register'],
    ['dot segment before a double slash', '/.//evil.com'],
    ['dot-dot before a double slash', '/..//evil.com'],
    ['encoded dot before a double slash', '/%2e//evil.com'],
    ['dot-dot segment in the middle', '/a/..//evil.com'],
    ['encoded dot-dot before a double slash', '/x/%2e%2e//evil.com'],
    ['upper-case encoded dots', '/%2E%2E//evil.com'],
    ['mixed-case encoded dots', '/a/%2e%2E//evil.com'],
    ['many dot segments', '/./././/evil.com'],
    ['too long', `/${'a'.repeat(3000)}`],
  ])('falls back to the default for %s', (_label, input) => {
    expect(safeNext(input)).toBe(DEFAULT_NEXT)
  })

  it.each(HOSTILE)('always returns a safe, stable same-origin path for %j', (input) => {
    const result = safeNext(input)
    expect(result.startsWith('/')).toBe(true)
    expect(result.startsWith('//')).toBe(false)
    expect(result.startsWith('/\\')).toBe(false)
    expect(
      [...result].some((char) => char.charCodeAt(0) < 32 || char === '\u007f' || char === '\\'),
    ).toBe(false)
    expect(new URL(result, 'http://app.test').origin).toBe('http://app.test')
    expect(new URL(result, 'http://app.test').pathname.startsWith('//')).toBe(false)
    // Sanitising the output again is a no-op.
    expect(safeNext(result)).toBe(result)
  })
})

describe('authPath', () => {
  it('omits next for the default landing pages', () => {
    expect(authPath('/login', '/home')).toBe('/login')
    expect(authPath('/login', '/')).toBe('/login')
    expect(authPath('/register', undefined)).toBe('/register')
    expect(authPath('/login', null)).toBe('/login')
  })

  it('carries a sanitised next', () => {
    expect(authPath('/login', '/group')).toBe('/login?next=%2Fgroup')
    expect(authPath('/register', '/progress?tab=x')).toBe('/register?next=%2Fprogress%3Ftab%3Dx')
  })

  it('drops an unsafe next', () => {
    expect(authPath('/login', '//evil.example')).toBe('/login')
    expect(authPath('/login', '/login')).toBe('/login')
    expect(authPath('/register', 'https://evil.example')).toBe('/register')
  })
})
