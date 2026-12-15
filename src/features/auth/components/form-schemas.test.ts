import { describe, expect, it } from 'vitest'
import { passwordBytes, passwordHint, registerSchema, resetPasswordSchema } from './form-schemas'

const valid = {
  displayName: 'Test User',
  email: 'test.user@example.test',
  confirmPassword: '',
}

function passwordError(password: string): string | undefined {
  const result = registerSchema.safeParse({ ...valid, password, confirmPassword: password })
  return result.error?.issues.find((issue) => issue.path[0] === 'password')?.message
}

describe('passwordHint', () => {
  it('counts down the characters still needed', () => {
    expect(passwordHint('')).toBe('At least 8 characters.')
    expect(passwordHint('abc')).toBe('5 more to go.')
    expect(passwordHint('abcdefg')).toBe('1 more to go.')
  })

  it('says "That will do." only for an acceptable password with no error showing', () => {
    expect(passwordHint('abcdefgh')).toBe('That will do.')
    expect(passwordHint('abcdefgh', true)).toBe('')
  })

  it('counts bytes for the maximum, like the schema', () => {
    const atLimit = 'a'.repeat(72)
    expect(passwordHint(atLimit)).toBe('That will do.')
    expect(passwordHint(`${atLimit}a`)).toBe('1 byte over the 72-byte limit.')
    // 37 two-byte characters: 37 characters but 74 bytes.
    const multibyte = 'é'.repeat(37)
    expect(multibyte).toHaveLength(37)
    expect(passwordBytes(multibyte)).toBe(74)
    expect(passwordHint(multibyte)).toBe('2 bytes over the 72-byte limit.')
  })

  it.each([
    '',
    'abc',
    'abcdefg',
    'abcdefgh',
    'a'.repeat(72),
    'a'.repeat(73),
    'é'.repeat(36),
    'é'.repeat(37),
    '😀'.repeat(19),
  ])('never says "That will do." when the schema rejects %j', (password) => {
    if (passwordError(password) !== undefined) {
      expect(passwordHint(password)).not.toBe('That will do.')
    } else {
      expect(passwordHint(password)).toBe('That will do.')
    }
  })
})

describe('resetPasswordSchema', () => {
  const issuesFor = (password: string, confirmPassword = password) =>
    resetPasswordSchema.safeParse({ password, confirmPassword }).error?.issues ?? []

  it('accepts a matching password that meets the sign-up rules', () => {
    expect(issuesFor('a fresh password').length).toBe(0)
  })

  it('applies the same length and byte rules as sign-up', () => {
    const tooShort = issuesFor('abc')
    expect(tooShort.map((issue) => issue.message)).toEqual(['Use at least 8 characters.'])
    expect(issuesFor('a'.repeat(72)).length).toBe(0)
    const tooLong = issuesFor('a'.repeat(73))
    expect(tooLong.map((issue) => issue.message)).toEqual([
      'That password is too long (the limit is 72 bytes).',
    ])
    expect(issuesFor('é'.repeat(37)).length).toBe(1) // 74 bytes
  })

  it('reports a mismatched confirmation on the confirm field', () => {
    const issues = issuesFor('a fresh password', 'something else')
    expect(issues).toHaveLength(1)
    expect(issues[0]?.path).toEqual(['confirmPassword'])
    expect(issues[0]?.message).toBe('The passwords don\u2019t match.')
  })
})
