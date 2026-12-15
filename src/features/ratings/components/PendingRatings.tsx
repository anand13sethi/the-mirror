import { useId } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { toAppError } from '@/lib/errors'
import { usePendingRatings } from '../hooks/use-ratings'
import { formatWhen } from '../labels'

const TITLE = 'Waiting for your rating'

type PendingRatingsProps = {
  /** Only members have pending ratings. Anyone else gets nothing, and nothing is read. */
  enabled: boolean
}

/**
 * The Showing Off posts this member has not rated and did not write, newest first, at most five.
 * Hidden while loading and when there is nothing to rate. Names and times only.
 */
export function PendingRatings({ enabled }: PendingRatingsProps) {
  const headingId = useId()
  const pending = usePendingRatings(enabled)

  if (!enabled) return null
  if (pending.data === undefined) {
    if (!pending.isError) return null
    return (
      <section aria-labelledby={headingId}>
        <ErrorState
          as="h3"
          title={TITLE}
          message={toAppError(pending.error).message}
          onRetry={() => void pending.refetch()}
        />
      </section>
    )
  }
  if (pending.data.length === 0) return null

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-2 rounded-lg border border-border p-[14px]"
    >
      <h3 id={headingId} className="text-[14px] font-bold">
        {TITLE}
      </h3>
      <ul className="grid gap-2">
        {pending.data.map((post) => (
          <li key={post.postId} className="text-[13px]">
            <span className="font-semibold">{post.authorName ?? 'Former member'}</span>{' '}
            <span className="subtitle text-[12px]">
              shared a Showing Off post,{' '}
              <time dateTime={post.createdAt}>{formatWhen(post.createdAt)}</time>
            </span>{' '}
            {/* Jumps to the post in the feed below (it is on the page when it is among the newest). */}
            <a
              href={`#post-${post.postId}`}
              className="inline-flex min-h-11 items-center text-[12px] font-semibold text-accent-foreground underline-offset-2 hover:underline"
            >
              Go to post
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
