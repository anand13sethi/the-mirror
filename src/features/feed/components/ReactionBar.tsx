import { Button } from '@/components/ui/button'
import type { ReactionEmoji, ReactionSummary } from '../types'

const REACTION_NAMES: Record<ReactionEmoji, string> = {
  '🔥': 'Fire',
  '💪': 'Flexed biceps',
  '👏': 'Clapping hands',
  '😂': 'Laughing',
  '💀': 'Skull',
  '🙌': 'Raising hands',
}

type ReactionBarProps = {
  reactions: ReactionSummary[]
  /** Only members react. The Ghost sees the counts without the buttons working. */
  canReact: boolean
  busy: boolean
  onToggle: (emoji: ReactionEmoji, on: boolean) => void
}

/** The six reactions with counts. A press toggles the signed-in person's own reaction. */
export function ReactionBar({ reactions, canReact, busy, onToggle }: ReactionBarProps) {
  return (
    <div role="group" aria-label="Reactions" aria-busy={busy} className="flex flex-wrap gap-1.5">
      {reactions.map(({ emoji, count, mine }) => (
        <Button
          key={emoji}
          type="button"
          size="sm"
          variant="secondary"
          className={
            mine
              ? 'border-primary bg-accent text-accent-foreground shadow-none hover:bg-accent'
              : undefined
          }
          aria-pressed={mine}
          aria-label={`${REACTION_NAMES[emoji]} reaction, ${count}`}
          disabled={!canReact || busy}
          onClick={() => onToggle(emoji, !mine)}
        >
          <span aria-hidden="true">{emoji}</span>
          <span aria-hidden="true">{count}</span>
        </Button>
      ))}
    </div>
  )
}
