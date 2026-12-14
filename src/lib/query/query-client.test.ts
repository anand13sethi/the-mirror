import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { createQueryClient, shouldRetry } from '@/lib/query/query-client'

describe('shouldRetry', () => {
  it.each(['network', 'unknown'] as const)('retries a %s failure once', (code) => {
    const error = new AppError(code)
    expect(shouldRetry(0, error)).toBe(true)
    expect(shouldRetry(1, error)).toBe(false)
  })

  it.each([
    'auth',
    'forbidden',
    'not_found',
    'validation',
    'rate_limited',
    'unconfigured',
  ] as const)('never retries %s', (code) => {
    expect(shouldRetry(0, new AppError(code))).toBe(false)
  })

  it('never retries a 4xx status, whatever the code', () => {
    expect(shouldRetry(0, new AppError('unknown', { status: 429 }))).toBe(false)
    expect(shouldRetry(0, new AppError('unknown', { status: 400 }))).toBe(false)
  })

  it('retries a 5xx once', () => {
    expect(shouldRetry(0, new AppError('unknown', { status: 503 }))).toBe(true)
  })

  it('classifies raw errors thrown by a query function too', () => {
    expect(shouldRetry(0, { code: 'PGRST116', status: 406 })).toBe(false)
    expect(shouldRetry(0, { status: 401 })).toBe(false)
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(0, 'a string was thrown')).toBe(true)
  })
})

describe('createQueryClient', () => {
  it('sets the default query options', () => {
    const queries = createQueryClient().getDefaultOptions().queries
    expect(queries?.staleTime).toBe(30_000)
    expect(queries?.refetchOnWindowFocus).toBe(true)
    expect(queries?.retry).toBe(shouldRetry)
  })

  it('returns a new client each time', () => {
    expect(createQueryClient()).not.toBe(createQueryClient())
  })
})
