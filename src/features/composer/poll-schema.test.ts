import { describe, expect, it } from 'vitest'
import { checkPoll } from './poll-schema'

describe('checkPoll', () => {
  it('accepts a question with two to four options and trims them', () => {
    const result = checkPoll('  Morning or evening?  ', [' Morning ', 'Evening', '', ''])
    expect(result.problems).toBeNull()
    expect(result.poll).toEqual({
      question: 'Morning or evening?',
      options: ['Morning', 'Evening'],
    })
  })

  it('asks for a question', () => {
    expect(checkPoll('  ', ['a', 'b']).problems?.question).toBe('Write a question.')
  })

  it('asks for at least two options, ignoring blank ones', () => {
    expect(checkPoll('Q?', ['a', '  ', '', '']).problems?.options).toBe('Add at least 2 options.')
  })

  it('refuses options that differ only in case or spacing at the ends', () => {
    expect(checkPoll('Q?', ['Yes', ' yes ']).problems?.options).toBe(
      'Each option needs to be different.',
    )
  })

  it('refuses a long question and a long option, by field', () => {
    const problems = checkPoll('q'.repeat(201), ['a', 'b'.repeat(61)]).problems
    expect(problems?.question).toBe('Use 200 characters or fewer.')
    expect(problems?.optionLengths[1]).toBe('Use 60 characters or fewer.')
  })

  it('counts characters, not bytes', () => {
    expect(checkPoll('🔥'.repeat(200), ['🔥'.repeat(60), 'b']).problems).toBeNull()
  })
})
