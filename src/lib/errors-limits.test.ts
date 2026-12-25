import { describe, expect, it } from 'vitest'
import { toAppError } from './errors'

describe('the post and photo limits', () => {
  it('turns the post and comment limit into a friendly rate-limit message', () => {
    const error = toAppError({ code: 'RL429', message: 'rate limit: too many posts and comments' })
    expect(error.code).toBe('rate_limited')
    expect(error.message).toMatch(/too many posts and comments in a row/i)
    expect(error.message).not.toContain('rate limit:')
  })

  it('turns the photo limit into its own message, not the one about a minute', () => {
    const error = toAppError({ code: 'RL430', message: 'rate limit: too many photo posts today' })
    expect(error.code).toBe('rate_limited')
    expect(error.message).toMatch(/photos for one day/i)
    expect(error.message).not.toMatch(/minute/)
  })

  it('leaves other rate limits with the usual message', () => {
    const error = toAppError({ code: 'over_request_rate_limit', status: 429 })
    expect(error.message).toBe('Slow down a little. Try again in a minute.')
  })
})
