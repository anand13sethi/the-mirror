import { Lock } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Badge } from '@/components/ui/badge'
import { toAppError } from '@/lib/errors'
import { useReceivedRatings } from '../hooks/use-progress'
import { formatAverage, RATING_KEYS, ratingSeries, type RatingKey } from '../my-ratings'
import { earliestDay, rangeInfo, rangeWindow, type RangeKey } from '../ranges'
import { entriesIn, fixedScale, type Entry } from '../series'
import { formatShortDay } from '../summary'
import type { ReceivedRating } from '../types'
import { LineChart } from './LineChart'

const SCALE = fixedScale(1, 5, [1, 2, 3, 4, 5])
/** Ratings arrive when posts do, not weekly, so no gap is a gap in the logging. */
const NO_BRIDGES = 100_000

function change(entry: Entry): string | null {
  if (entry.delta === null) return null
  if (entry.delta === 0) return 'Same as the post before'
  return `${Math.abs(entry.delta).toFixed(1)} ${entry.delta < 0 ? 'lower' : 'higher'} than the post before`
}

function CategoryChart({
  ratings,
  ratingKey,
  label,
  range,
  today,
}: {
  ratings: readonly ReceivedRating[]
  ratingKey: RatingKey
  label: string
  range: RangeKey
  today: string
}) {
  const series = ratingSeries(ratings, ratingKey)
  const window = rangeWindow(range, today, earliestDay(series.map((entry) => entry.day)))
  const inWindow = entriesIn(series, window)
  const rated = new Map(series.map((entry) => [entry.day, entry.rated]))
  const latest = inWindow[inWindow.length - 1]
  const first = inWindow[0]
  const words = rangeInfo(range).words
  const dayText = (entry: Entry) => {
    const count = rated.get(entry.day) ?? 0
    return `Posts from ${formatShortDay(entry.day)}, rated by ${count} ${count === 1 ? 'person' : 'people'}`
  }

  let summary = 'No rated posts yet.'
  if (series.length > 0 && inWindow.length === 0) summary = `No rated posts in ${words}.`
  else if (latest && first && latest !== first) {
    const delta = Math.round((latest.value - first.value) * 10) / 10
    summary =
      delta === 0
        ? `Same as your first rated post in ${words}.`
        : `${Math.abs(delta).toFixed(1)} ${delta < 0 ? 'lower' : 'higher'} than your first rated post in ${words}.`
  } else if (latest) summary = 'One rated day so far.'

  return (
    <div className="grid min-w-0 content-start gap-2">
      <h3 className="mb-0 eyebrow">{label}</h3>
      <p className="font-display text-[28px]/none font-medium tracking-[-0.02em] tabular-nums">
        {latest ? formatAverage(latest.value) : 'Not rated yet'}
      </p>
      <p className="subtitle text-[13px]">{summary}</p>
      {inWindow.length > 0 && (
        <>
          <LineChart
            label={`${label} average over time`}
            all={series}
            window={window}
            scale={SCALE}
            height={156}
            gapDays={NO_BRIDGES}
            valueText={formatAverage}
            dayText={dayText}
            changeText={change}
            legendLabel="Average of the day’s rated posts"
          />
          <div className="sr-only">
            <table>
              <caption>{`${label} average by day, ${words}`}</caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Average</th>
                </tr>
              </thead>
              <tbody>
                {inWindow.map((entry) => (
                  <tr key={entry.day}>
                    <th scope="row">{dayText(entry)}</th>
                    <td>{formatAverage(entry.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

/**
 * "My ratings": what other members scored your Showing off posts, by category, over the selected
 * range. Private to you: the database returns only averages for your own posts, with nobody who
 * rated named. Scores are impressions, not measurements, and the section says so.
 */
export function MyRatings({ range, today }: { range: RangeKey; today: string }) {
  const ratings = useReceivedRatings(true)

  let body
  if (ratings.isPending) {
    body = <LoadingState label="Loading your ratings…" />
  } else if (ratings.isError) {
    body = (
      <ErrorState
        as="h3"
        title="My ratings"
        message={toAppError(ratings.error).message}
        onRetry={() => void ratings.refetch()}
      />
    )
  } else if (ratings.data.length === 0) {
    body = (
      <p className="subtitle">
        No ratings yet. When members rate your Showing off posts, the averages chart here.
      </p>
    )
  } else {
    body = (
      <div className="grid gap-8 md:grid-cols-3 md:gap-6">
        {RATING_KEYS.map((category) => (
          <CategoryChart
            key={category.key}
            ratings={ratings.data}
            ratingKey={category.key}
            label={category.label}
            range={range}
            today={today}
          />
        ))}
      </div>
    )
  }

  return (
    <section aria-labelledby="progress-ratings-heading" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="progress-ratings-heading" className="mb-0">
          My ratings
        </h2>
        <Badge variant="neutral" className="gap-1.5">
          <Lock className="size-3" aria-hidden="true" />
          Only you can see these
        </Badge>
      </div>
      <div className="grid gap-4 surface p-5 sm:p-6">
        {body}
        <p className="subtitle text-[13px]">
          Averages of your Showing off posts, by day. No one who rated is named. Scores are
          subjective impressions, not objective measurements.
        </p>
      </div>
    </section>
  )
}
