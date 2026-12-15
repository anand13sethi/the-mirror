import { useId, useState, type FormEvent } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { FormAlert } from '@/components/common/FormAlert'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { toAppError } from '@/lib/errors'
import { useRatePost, useRatingSummary } from '../hooks/use-ratings'
import {
  RATING_CATEGORIES,
  RATING_CATEGORY_LABELS,
  RATING_DISCLAIMER,
  SCORE_VALUES,
  formatScore,
  type RatingCategory,
} from '../labels'
import type { PostRatingSummary, Scores } from '../types'

type RatingPanelProps = {
  postId: string
  /** The author of the post. The author reads the ratings but cannot rate their own post. */
  authorId: string
  /** The signed-in person. Null when nobody is signed in. */
  userId: string | null
  /** Only members rate. The Ghost reads the ratings and cannot rate. */
  canRate: boolean
  /** False while the feed's batch read of ratings is on its way. Defaults to true. */
  summaryReady?: boolean
}

function isComplete(scores: Partial<Scores>): scores is Scores {
  return (
    scores.faceSkin !== undefined && scores.hair !== undefined && scores.presentation !== undefined
  )
}

function ratedLine(summary: PostRatingSummary): string {
  const members = summary.memberCount === 1 ? 'member' : 'members'
  return `${summary.ratedCount} of ${summary.memberCount} ${members} rated this`
}

/**
 * The ratings of one Showing Off post, below the post. Everyone who may read sees the averages out
 * of 5, the overall, how many members rated, and each rater by name with their three scores. A
 * member who is not the author sees five buttons per category and a Save button. The author and
 * the Ghost see the same numbers with no controls. Scores are shown as they are: nothing is
 * invented, and "Not rated yet" stands in for a number that does not exist.
 */
export function RatingPanel({
  postId,
  authorId,
  userId,
  canRate,
  summaryReady = true,
}: RatingPanelProps) {
  const headingId = useId()
  const summary = useRatingSummary(postId, summaryReady)
  const rate = useRatePost()
  // What the member has picked but not yet saved. Until they pick, the saved scores show.
  const [draft, setDraft] = useState<Partial<Scores>>({})

  if (summary.data === undefined) {
    if (summary.isError) {
      return (
        <ErrorState
          as="h3"
          title="Ratings"
          message={toAppError(summary.error).message}
          onRetry={() => void summary.refetch()}
        />
      )
    }
    return <LoadingState label="Loading ratings…" lines={1} />
  }
  // Not a Showing Off post (or not there): nothing to rate or show.
  if (summary.data === null) return null

  const data = summary.data
  const isAuthor = userId !== null && userId === authorId
  const canRateHere = canRate && !isAuthor
  const selected: Partial<Scores> = { ...data.mine, ...draft }

  function choose(category: RatingCategory, value: number) {
    rate.reset()
    setDraft((current) => ({ ...current, [category]: value }))
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isComplete(selected)) return
    rate.mutate({ postId, scores: selected })
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-3 border-t border-border pt-3">
      <h3 id={headingId} className="text-[14px] font-bold">
        Ratings
      </h3>

      <dl className="grid gap-1 text-[13px]">
        {RATING_CATEGORIES.map((category) => (
          <div key={category} className="flex justify-between gap-3">
            <dt>{RATING_CATEGORY_LABELS[category]}</dt>
            <dd className="font-semibold">{formatScore(data.averages[category])}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-border pt-1">
          <dt>Overall</dt>
          <dd className="font-semibold">{formatScore(data.overall)}</dd>
        </div>
      </dl>
      <p className="subtitle text-[12px]">{ratedLine(data)}</p>

      {data.raters.length === 0 ? (
        <p className="subtitle text-[12px]">Nobody has rated this yet.</p>
      ) : (
        <ul
          aria-label="Ratings by member, scores for Face & Skin, Hair and Presentation"
          className="grid gap-1 text-[13px]"
        >
          {data.raters.map((rater, index) => (
            <li key={`${index}-${rater.displayName}`}>
              {`Rated by ${rater.displayName}: ${rater.faceSkin} / ${rater.hair} / ${rater.presentation}`}
            </li>
          ))}
        </ul>
      )}

      {isAuthor && <p className="text-[13px] font-semibold">You can't rate your own post</p>}
      {!isAuthor && !canRate && (
        <p className="subtitle text-[12px]">
          Only members can rate. You can read the ratings here.
        </p>
      )}

      {canRateHere && (
        <form noValidate onSubmit={save} className="grid gap-3">
          {RATING_CATEGORIES.map((category) => {
            const label = RATING_CATEGORY_LABELS[category]
            return (
              <fieldset key={category} className="grid gap-1.5">
                <legend className="text-[13px] font-semibold">{label}</legend>
                <div className="flex gap-1.5">
                  {SCORE_VALUES.map((value) => {
                    const picked = selected[category] === value
                    return (
                      <Button
                        key={value}
                        type="button"
                        variant={picked ? 'default' : 'secondary'}
                        aria-pressed={picked}
                        aria-label={`${label}: ${value} out of 5`}
                        disabled={rate.isPending}
                        onClick={() => choose(category, value)}
                        className="min-h-11 min-w-11 flex-1 px-0"
                      >
                        {value}
                      </Button>
                    )
                  })}
                </div>
              </fieldset>
            )
          })}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!isComplete(selected) || rate.isPending}>
              {rate.isPending ? 'Saving…' : 'Save rating'}
            </Button>
            {!isComplete(selected) && (
              <p className="subtitle text-[12px]">Choose a score for each category to save.</p>
            )}
            {rate.isSuccess && (
              <p role="status" className="text-[12px] font-semibold">
                Rating saved.
              </p>
            )}
          </div>
          {rate.error && <FormAlert message={toAppError(rate.error).message} />}
        </form>
      )}

      <p className="subtitle text-[12px]">{RATING_DISCLAIMER}</p>
    </section>
  )
}
