import { Link } from 'react-router'
import { formatWeekRange } from '@/lib/date-format'
import { RECAP_COPY, joinNames } from '../recap-copy'
import type { Recap } from '../types'

/**
 * The awards of one week, each with its winners by display name. Ties share an award. Behaviour
 * only: there is nothing here about body metrics or ratings.
 */
export function RecapAwards({ recap }: { recap: Recap }) {
  if (recap.awards.length === 0) {
    return <p className="text-[14px] text-muted-foreground">Nobody stood out this week.</p>
  }
  return (
    <ul aria-label={`Awards for ${formatWeekRange(recap.week)}`} className="grid gap-3">
      {recap.awards.map(({ award, value, winners }) => {
        const copy = RECAP_COPY[award]
        const hypedPost = award === 'most_hyped' ? winners.find((winner) => winner.postId) : null
        return (
          <li key={award} className="grid gap-0.5">
            <p className="text-[12px] font-medium tracking-[0.04em] text-muted-foreground uppercase">
              {copy.title}
            </p>
            <p className="font-display text-[19px]/[1.25] tracking-[-0.01em]">
              {joinNames(winners.map((winner) => winner.name))}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {copy.line} <span className="whitespace-nowrap">{copy.detail(value)}.</span>
              {hypedPost?.postId && (
                <>
                  {' '}
                  <Link
                    to={`/post/${hypedPost.postId}`}
                    className="inline-flex min-h-11 items-center font-semibold text-accent-foreground underline underline-offset-4"
                  >
                    See the post
                  </Link>
                </>
              )}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
