import { useId, useState } from 'react'
import { Link } from 'react-router'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useHomeCounts } from '@/features/home'
import { formatDateTime } from '@/lib/date-format'
import { toAppError } from '@/lib/errors'
import { usePendingRatings } from '../hooks/use-ratings'

const TITLE = 'Waiting for your rating'

type PendingRatingsProps = {
  /** Only members have pending ratings. Anyone else gets nothing, and nothing is read. */
  enabled: boolean
}

/**
 * A line on Home when Showing Off posts wait for this member's rating (posts they did not write and
 * have not rated). The number comes from the one count Home asks for; "Review" opens a sheet that
 * reads the five newest, names and times only. Nothing at all when there is nothing to rate.
 */
export function PendingRatings({ enabled }: PendingRatingsProps) {
  const [open, setOpen] = useState(false)
  const counts = useHomeCounts()
  const count = enabled ? (counts.data?.pendingRatings ?? 0) : 0

  return (
    <>
      {count > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-soft p-4">
          <p className="flex min-w-0 items-center gap-2.5 text-[15px]">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brass" />
            <span>{`${count} ${count === 1 ? 'post is' : 'posts are'} waiting for your rating.`}</span>
          </p>
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            Review
          </Button>
        </div>
      )}
      {/* Mounted even when the line goes away, so rating the last post does not yank the sheet. */}
      {enabled && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent title={TITLE} description="Newest first. Names and times only.">
            <PendingList />
          </SheetContent>
        </Sheet>
      )}
    </>
  )
}

function PendingList() {
  const headingId = useId()
  const pending = usePendingRatings(true)

  if (pending.data === undefined) {
    if (!pending.isError) return <LoadingState label="Loading posts to rate" />
    return (
      <ErrorState
        as="h3"
        title={TITLE}
        message={toAppError(pending.error).message}
        onRetry={() => void pending.refetch()}
      />
    )
  }
  if (pending.data.length === 0) return <p className="subtitle">Nothing left to rate.</p>

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="sr-only">
        {TITLE}
      </h3>
      <ul className="grid gap-2">
        {pending.data.map((post) => (
          <li key={post.postId} className="text-[13px]">
            <span className="font-semibold">{post.authorName ?? 'Former member'}</span>{' '}
            <span className="subtitle text-[12px]">
              shared a Showing Off post,{' '}
              <time dateTime={post.createdAt} className="whitespace-nowrap">
                {formatDateTime(post.createdAt)}
              </time>
            </span>
            {/* The post page loads the post by id, so this works however far down the feed it is. */}{' '}
            <Link
              to={`/post/${post.postId}`}
              className="inline-flex min-h-11 items-center text-[13px] font-medium whitespace-nowrap text-accent-foreground underline underline-offset-2"
            >
              Go to post
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
