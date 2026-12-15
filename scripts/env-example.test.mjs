import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseEnv } from '../src/config/env-validation.ts'

describe('.env.example', () => {
  it('copied as-is yields the missing state, not a configured one', () => {
    const text = readFileSync(join(import.meta.dirname, '..', '.env.example'), 'utf8')
    const values = {}
    for (const line of text.split('\n')) {
      const match = /^([A-Z0-9_]+)=(.*)$/.exec(line)
      if (match) values[match[1]] = match[2]
    }
    expect(Object.keys(values).sort()).toEqual([
      'VITE_SUPABASE_PUBLISHABLE_KEY',
      'VITE_SUPABASE_URL',
      'VITE_VAPID_PUBLIC_KEY',
    ])
    expect(parseEnv(values)).toEqual({
      configured: false,
      reason: 'missing',
      variables: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'],
    })
  })
})
