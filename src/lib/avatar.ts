export const AVATAR_TONES = ['indigo', 'peach', 'green', 'purple'] as const
export type AvatarTone = (typeof AVATAR_TONES)[number]

/** Deterministic soft colour for a seed (FNV-1a hash), so a person keeps their colour everywhere. */
export function getAvatarTone(seed: string): AvatarTone {
  let hash = 0x811c9dc5
  for (const char of seed.trim().toLowerCase()) {
    hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193)
  }
  return AVATAR_TONES[(hash >>> 0) % AVATAR_TONES.length]!
}

/** "Member A" -> "MA"; a single word gives its first two letters ("You" -> "YO"). */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]
  if (!first) return '?'
  const letters =
    words.length > 1
      ? [first, words[words.length - 1]!].map((w) => [...w][0]!)
      : [...first].slice(0, 2)
  return letters.join('').toUpperCase()
}
