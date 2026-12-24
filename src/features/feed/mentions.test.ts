import { describe, expect, it } from 'vitest'
import { activeMention, insertMention, matchingMembers, mentionedIds } from './mentions'

const MEMBERS = [
  { id: 'a', displayName: 'Asha Rao' },
  { id: 'r', displayName: 'Ravi' },
  { id: 'm', displayName: 'Meera' },
]

describe('activeMention', () => {
  it('finds an @ at the start or after a space, up to the cursor', () => {
    expect(activeMention('@', 1)).toEqual({ start: 0, query: '' })
    expect(activeMention('Well done @ra', 13)).toEqual({ start: 10, query: 'ra' })
  })

  it('ignores an @ inside a word, or one the cursor has moved past', () => {
    expect(activeMention('mail me at a@b', 14)).toBeNull()
    expect(activeMention('@ravi nice', 10)).toBeNull()
  })

  it('looks only at the text before the cursor', () => {
    expect(activeMention('@ra and more', 3)).toEqual({ start: 0, query: 'ra' })
  })
})

describe('matchingMembers', () => {
  it('matches the start of the name or of any word in it, not case sensitive', () => {
    expect(matchingMembers(MEMBERS, 'ra').map((member) => member.id)).toEqual(['a', 'r'])
    expect(matchingMembers(MEMBERS, 'ME').map((member) => member.id)).toEqual(['m'])
  })

  it('lists everyone for an empty query', () => {
    expect(matchingMembers(MEMBERS, '')).toHaveLength(3)
  })
})

describe('insertMention', () => {
  it('replaces the typed @ and query with the name and a space', () => {
    const mention = { start: 10, query: 'ra' }
    expect(insertMention('Well done @ra', mention, 13, 'Ravi')).toEqual({
      text: 'Well done @Ravi ',
      cursor: 16,
    })
  })

  it('keeps the text after the cursor', () => {
    expect(insertMention('@r nice', { start: 0, query: 'r' }, 2, 'Ravi')).toEqual({
      text: '@Ravi  nice',
      cursor: 6,
    })
  })
})

describe('mentionedIds', () => {
  it('keeps each picked member once while their @Name is still in the text', () => {
    expect(mentionedIds('@Ravi well done, @Ravi', MEMBERS)).toEqual(['r'])
    expect(mentionedIds('@Asha Rao and @Meera', MEMBERS)).toEqual(['a', 'm'])
  })

  it('drops a member whose name was deleted after picking', () => {
    expect(mentionedIds('well done', MEMBERS)).toEqual([])
  })
})
