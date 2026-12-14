import { describe, expect, it } from 'vitest'
import { buildCliArgs, looksLikeGeneratedTypes, validateEnv } from './db-types.mjs'

describe('db-types script', () => {
  it('asks for both variables when neither is set', () => {
    const result = validateEnv({})
    expect(result.ok).toBe(false)
    expect(result.problems).toHaveLength(2)
  })

  it('rejects a project id that is a URL or has the wrong shape', () => {
    const result = validateEnv({
      SUPABASE_PROJECT_ID: 'https://example.supabase.co',
      SUPABASE_ACCESS_TOKEN: 'sbp_fake',
    })
    expect(result.ok).toBe(false)
  })

  it('accepts a plausible project id and token', () => {
    expect(
      validateEnv({
        SUPABASE_PROJECT_ID: 'abcdefghijklmnopqrst',
        SUPABASE_ACCESS_TOKEN: 'sbp_fake',
      }),
    ).toEqual({ ok: true, projectId: 'abcdefghijklmnopqrst' })
  })

  it('only accepts output that looks like generated types', () => {
    expect(looksLikeGeneratedTypes('export type Database = {}')).toBe(true)
    expect(looksLikeGeneratedTypes('')).toBe(false)
    expect(looksLikeGeneratedTypes('Error: access token not provided')).toBe(false)
  })

  it('turns off agent detection so the CLI prints plain types and errors', () => {
    expect(buildCliArgs('abcdefghijklmnopqrst')).toEqual([
      'gen',
      'types',
      'typescript',
      '--remote=abcdefghijklmnopqrst',
      '--schema',
      'public',
      '--agent=no',
    ])
  })
})
