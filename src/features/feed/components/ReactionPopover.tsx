import { SmilePlus } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { reactionWho } from '../reaction-names'
import type { ReactionEmoji, ReactionSummary } from '../types'

const REACTION_NAMES: Record<ReactionEmoji, string> = {
  '🔥': 'Fire',
  '💪': 'Flexed biceps',
  '👏': 'Clapping hands',
  '😂': 'Laughing',
  '💀': 'Skull',
  '🙌': 'Raising hands',
}

type ReactionPopoverProps = {
  reactions: ReactionSummary[]
  /** Only members react. The Ghost sees the counts without the buttons working. */
  canReact: boolean
  /** False while the device is offline: a reaction could not be sent, so the buttons wait. */
  online?: boolean
  onToggle: (emoji: ReactionEmoji, on: boolean) => void
}

/**
 * The reactions on a post, kept quiet: a small summary of what people chose, and a popover with the
 * six reactions to choose from. A press toggles the signed-in person's own reaction.
 */
export function ReactionPopover({
  reactions,
  canReact,
  online = true,
  onToggle,
}: ReactionPopoverProps) {
  const total = reactions.reduce((sum, reaction) => sum + reaction.count, 0)
  const top = [...reactions]
    .filter((reaction) => reaction.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
  const mine = reactions.some((reaction) => reaction.mine)
  const who = reactionWho(reactions)

  return (
    <Popover>
      <PopoverTrigger
        className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-soft hover:text-foreground aria-expanded:bg-soft aria-expanded:text-foreground"
        aria-label={
          total === 0
            ? 'React to this post'
            : `Reactions, ${total} so far${mine ? ', including yours' : ''}. Choose a reaction`
        }
      >
        {top.length === 0 ? (
          <>
            <SmilePlus aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
            <span aria-hidden="true">React</span>
          </>
        ) : (
          <>
            <span aria-hidden="true" className="flex gap-0.5 text-[15px]">
              {top.map((reaction) => (
                <span key={reaction.emoji}>{reaction.emoji}</span>
              ))}
            </span>
            <span aria-hidden="true" className={cn('tabular-nums', mine && 'text-foreground')}>
              {total}
            </span>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent aria-label="Reactions" className="max-w-80 p-1.5" align="start" side="top">
        <div role="group" aria-label="Reactions" className="grid grid-cols-3 gap-1 sm:grid-cols-6">
          {reactions.map(({ emoji, count, mine: isMine }) => (
            <button
              key={emoji}
              type="button"
              aria-pressed={isMine}
              aria-label={`${REACTION_NAMES[emoji]} reaction, ${count}`}
              disabled={!canReact || !online}
              onClick={() => onToggle(emoji, !isMine)}
              className={cn(
                'flex min-h-11 min-w-12 flex-col items-center justify-center rounded-xl px-2 py-1 transition-colors hover:bg-soft disabled:opacity-50',
                isMine && 'bg-soft ring-1 ring-ink/25',
              )}
            >
              <span aria-hidden="true" className="text-[20px]/none">
                {emoji}
              </span>
              <span
                aria-hidden="true"
                className="mt-1 text-[12px]/none text-muted-foreground tabular-nums"
              >
                {count}
              </span>
            </button>
          ))}
        </div>
        {!canReact && (
          <p className="px-1.5 pt-2 pb-0.5 text-[12px]/[1.35] text-muted-foreground">
            Read-only: only members can react.
          </p>
        )}
        {!online && canReact && (
          <p role="status" className="px-2 pt-2 text-[12px]/[1.4] text-muted-foreground">
            You're offline, so reactions are paused until you're back.
          </p>
        )}
        {who.length > 0 && <ReactionWhoList who={who} />}
      </PopoverContent>
    </Popover>
  )
}

/** Who reacted, by display name, one line per reaction: "🔥 You, Asha". */
export function ReactionWhoList({
  who,
  className,
}: {
  who: { emoji: string; text: string }[]
  className?: string
}) {
  if (who.length === 0) return null
  return (
    <ul
      aria-label="Who reacted"
      className={cn('mt-2 grid gap-1 border-t border-border px-2 pt-2', className)}
    >
      {who.map(({ emoji, text }) => (
        <li key={emoji} className="text-[13px]/[1.4] text-muted-foreground">
          <span aria-hidden="true">{emoji}</span>
          <span className="sr-only">{REACTION_NAMES[emoji as ReactionEmoji]}: </span> {text}
        </li>
      ))}
    </ul>
  )
}
