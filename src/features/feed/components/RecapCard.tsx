import { MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { formatWeekRange } from '@/lib/date-format'
import { RECAP_AUTHOR } from '../labels'
import type { FeedPost, ReactionEmoji } from '../types'
import { PostSheet } from './PostSheet'
import { ReactionPopover } from './ReactionPopover'
import { RecapAwards } from './RecapAwards'

type RecapCardProps = {
  post: FeedPost
  userId: string | null
  canInteract: boolean
  isAdmin: boolean
  online: boolean
  onReact: (postId: string, emoji: ReactionEmoji, on: boolean) => void
  onDelete: (postId: string) => void
}

/**
 * The weekly recap, at the top of the feed once a week: who won which award. It belongs to the
 * group, not to a member, and sends no notification of its own. Members react and comment like on
 * any post. It is as tall as its awards, so it is not held to the feed's card heights.
 */
export function RecapCard({
  post,
  userId,
  canInteract,
  isAdmin,
  online,
  onReact,
  onDelete,
}: RecapCardProps) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const recap = post.recap
  if (!recap) return null

  return (
    <article
      aria-label={`Weekly recap, ${formatWeekRange(recap.week)}`}
      className="relative grid gap-4 overflow-hidden surface-soft px-5 py-5 sm:px-6"
    >
      <header className="grid gap-0.5">
        <p className="text-[12px] font-medium tracking-[0.04em] text-muted-foreground uppercase">
          {RECAP_AUTHOR} · Weekly recap
        </p>
        <h3 className="font-display text-[24px]/[1.15] tracking-[-0.02em]">
          {formatWeekRange(recap.week)}
        </h3>
      </header>

      <RecapAwards recap={recap} />

      <div className="-mx-2 flex flex-wrap items-center gap-1">
        <ReactionPopover
          reactions={post.reactions}
          canReact={canInteract}
          online={online}
          onToggle={(emoji, on) => onReact(post.id, emoji, on)}
        />
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={`Comments, ${post.commentCount}`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-soft hover:text-foreground"
        >
          <MessageCircle aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
          <span aria-hidden="true" className="tabular-nums">
            {post.commentCount}
          </span>
        </button>
        {/* Home shows the full week under the leaderboard, on the same page as this card. */}
        <a
          href="#leaderboard-heading"
          className="ml-auto inline-flex min-h-11 items-center px-3 text-[13px] font-semibold text-accent-foreground underline underline-offset-4"
        >
          See the week in full
        </a>
      </div>

      <PostSheet
        post={post}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        userId={userId}
        canInteract={canInteract}
        isAdmin={isAdmin}
        online={online}
        onReact={onReact}
        onDelete={onDelete}
      />
    </article>
  )
}
