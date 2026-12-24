import type { RecapAwardKey } from './types'

type AwardCopy = {
  title: string
  /** One line of personality under the title. Copy for the owner's approval. */
  line: string
  /** What the number means, for a winner. */
  detail: (value: number) => string
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/**
 * The words of each award. Behaviour only: nothing here refers to weight, waist, body fat, photos or
 * appearance ratings, which the awards never use.
 */
export const RECAP_COPY: Record<RecapAwardKey, AwardCopy> = {
  most_consistent: {
    title: 'Most consistent',
    line: 'Showed up when it counted.',
    detail: (value) => plural(value, 'check-in day', 'check-in days'),
  },
  streak_keeper: {
    title: 'Streak keeper',
    line: 'The chain is still alive.',
    detail: (value) => `${plural(value, 'week', 'weeks')} in a row`,
  },
  most_hyped: {
    title: 'Most-hyped post',
    line: 'The post everyone had to react to.',
    detail: (value) => plural(value, 'reaction', 'reactions'),
  },
  sleep_champion: {
    title: 'Sleep champion',
    line: 'Seven hours or more, night after night.',
    detail: (value) => plural(value, 'night', 'nights'),
  },
  couch_mvp: {
    title: 'Couch MVP',
    line: 'Gave the sofa its best week.',
    detail: (value) =>
      value === 0
        ? 'No days over 8k steps'
        : plural(value, 'day over 8k steps', 'days over 8k steps'),
  },
}

/** "Asha", "Asha and Ravi", "Asha, Ravi and Meera". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
