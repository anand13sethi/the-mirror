import { useId } from 'react'
import { Link } from 'react-router'
import { ErrorState } from '@/components/common/ErrorState'
import { formatDateTime } from '@/lib/date-format'
import { toAppError } from '@/lib/errors'
import { usePendingRatings } from '../hooks/use-ratings'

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
    <section aria-labelledby={headingId} className="grid gap-2 rounded-2xl bg-soft p-4">
      <h3 id={headingId} className="mb-0 text-[14px] font-semibold">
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
