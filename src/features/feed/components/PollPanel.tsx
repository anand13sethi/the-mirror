import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useVotePoll } from '../hooks/use-feed'
import type { FeedPost, PollOption } from '../types'

type PollPanelProps = {
  post: FeedPost
  /** The signed-in person, to mark their own vote. Null when nobody is signed in. */
  userId: string | null
  /** Only members vote. The Ghost reads the votes and cannot vote. */
  canVote: boolean
  /** False while the device is offline: a vote could not be sent. */
  online: boolean
}

/** Everyone who chose an option, by display name, with the signed-in person as "You". */
function voterNames(option: PollOption, userId: string | null): string {
  const mine = option.voters.some((voter) => voter.userId === userId)
  const others = option.voters
    .filter((voter) => voter.userId !== userId)
    .map((voter) => voter.name ?? 'Former member')
  return (mine ? ['You', ...others] : others).join(', ')
}

/**
 * The options of a poll with the votes so far. One vote per member, which they can change by
 * choosing another option. Votes are shown by name: the group is four friends, and the owner
 * decided they are not secret. The Ghost reads them but cannot vote.
 */
export function PollPanel({ post, userId, canVote, online }: PollPanelProps) {
  const vote = useVotePoll()
  const options = post.poll ?? []
  const total = options.reduce((sum, option) => sum + option.voters.length, 0)
  const disabled = !canVote || !online

  return (
    <section aria-label="Poll" className="grid gap-3">
      <ul className="grid gap-2">
        {options.map((option) => {
          const count = option.voters.length
          const chosen = option.voters.some((voter) => voter.userId === userId)
          const share = total === 0 ? 0 : Math.round((count / total) * 100)
          const names = voterNames(option, userId)
          return (
            <li key={option.id}>
              <button
                type="button"
                aria-pressed={chosen}
                disabled={disabled}
                onClick={() => {
                  if (!chosen) vote.mutate({ postId: post.id, optionId: option.id })
                }}
                className={cn(
                  'relative grid min-h-11 w-full gap-0.5 overflow-hidden rounded-xl border px-4 py-2.5 text-left transition-colors disabled:cursor-default',
                  chosen ? 'border-ink/40 bg-soft' : 'border-border bg-surface',
                  !disabled && !chosen && 'hover:bg-soft',
                )}
              >
                <span
                  aria-hidden="true"
                  style={{ width: `${share}%` }}
                  className="absolute inset-y-0 left-0 bg-success-soft/70"
                />
                <span className="relative flex items-center gap-2 text-[15px] font-medium">
                  {chosen && <Check aria-hidden="true" className="size-4 shrink-0" />}
                  <span className="min-w-0 flex-1">{option.label}</span>
                  <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
                    {count === 1 ? '1 vote' : `${count} votes`}
                  </span>
                </span>
                {names && (
                  <span className="relative text-[12px]/[1.4] text-muted-foreground">{names}</span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {!canVote && (
        <p className="text-[13px] text-muted-foreground">
          Only members can vote. You can see the votes.
        </p>
      )}
      {canVote && !online && (
        <p role="status" className="text-[13px] text-muted-foreground">
          You're offline, so voting is paused until you're back.
        </p>
      )}
      {canVote && online && (
        <p className="text-[13px] text-muted-foreground">
          One vote each. Choose another option to change yours.
        </p>
      )}
    </section>
  )
}
