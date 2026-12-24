/** A member who can be named with @ in a comment. */
export type Mentionable = { id: string; displayName: string }

/** An "@" being typed: where it starts in the text and what follows it so far. */
export type MentionQuery = { start: number; query: string }

const LONGEST_QUERY = 30

/**
 * The @ the cursor is in, if any: an @ at the start or after a space, followed by letters up to the
 * cursor. Typing a space ends it, so an email-like "a@b" never opens the picker.
 */
export function activeMention(text: string, cursor: number): MentionQuery | null {
  const before = text.slice(0, cursor)
  const match = new RegExp(`(^|\\s)@([^\\s@]{0,${LONGEST_QUERY}})$`).exec(before)
  if (!match) return null
  const query = match[2] ?? ''
  return { start: cursor - query.length - 1, query }
}

/** Members whose name, or any word of it, starts with what was typed. Empty query lists everyone. */
export function matchingMembers(members: Mentionable[], query: string): Mentionable[] {
  const needle = query.trim().toLowerCase()
  return members.filter((member) =>
    needle === ''
      ? true
      : member.displayName
          .toLowerCase()
          .split(/\s+/)
          .some((word) => word.startsWith(needle)),
  )
}

/** Puts "@Name " where the @ was typed. Returns the new text and where the cursor goes. */
export function insertMention(
  text: string,
  mention: MentionQuery,
  cursor: number,
  name: string,
): { text: string; cursor: number } {
  const inserted = `@${name} `
  return {
    text: text.slice(0, mention.start) + inserted + text.slice(cursor),
    cursor: mention.start + inserted.length,
  }
}

/**
 * The ids to store with the comment: the picked members whose "@Name" is still in the text, each
 * once. A name that was deleted after picking is not stored, so nobody is told about it.
 */
export function mentionedIds(text: string, picked: Mentionable[]): string[] {
  return [
    ...new Set(
      picked.filter((member) => text.includes(`@${member.displayName}`)).map((member) => member.id),
    ),
  ]
}
