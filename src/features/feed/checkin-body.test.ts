import { describe, expect, it } from 'vitest'
import { splitCheckinBody } from './checkin-body'

describe('splitCheckinBody', () => {
  it('reads the first line as what was logged and the second as the verdict', () => {
    expect(
      splitCheckinBody(
        'Sleep 7.5h · Worked out · 8.5K steps\nWins: you actually trained. Respect.',
      ),
    ).toEqual({
      stats: 'Sleep 7.5h · Worked out · 8.5K steps',
      verdict: 'Wins: you actually trained. Respect.',
    })
  })

  it('reads a body with no line break as the verdict alone', () => {
    expect(splitCheckinBody('Just words')).toEqual({ stats: '', verdict: 'Just words' })
  })

  it('reads an empty body as nothing, so the card can say it is quiet', () => {
    expect(splitCheckinBody('')).toEqual({ stats: '', verdict: '' })
  })
})
