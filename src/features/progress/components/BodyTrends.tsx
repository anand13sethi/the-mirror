import { Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { BodyCheckin } from '@/features/checkins'
import { rangeInfo, type DayWindow, type RangeKey } from '../ranges'
import { entriesIn, niceScale, type Entry } from '../series'
import { formatShortDay, NOT_LOGGED } from '../summary'
import {
  bodyRange,
  describeChange,
  formatValue,
  pointChange,
  TREND_METRICS,
  type TrendMetric,
} from '../trends'
import { LineChart } from './LineChart'

/** An entry is weekly, so a gap of more than a week is a week not logged. */
const GAP_DAYS = 7

function MetricCard({
  rows,
  metricKey,
  window,
  range,
}: {
  rows: BodyCheckin[]
  metricKey: TrendMetric
  window: DayWindow
  range: RangeKey
}) {
  const data = bodyRange(rows, metricKey, window)
  const { metric, latest, change, inWindow, all } = data
  const headingId = `progress-${metric.key}-heading`
  const words = rangeInfo(range).words

  let changeLine: string
  if (all.length === 0) changeLine = 'Log your first value to start a trend.'
  else if (inWindow.length === 0) changeLine = `Nothing logged in ${words}.`
  else if (change === null) changeLine = 'Log one more week to see a change.'
  else changeLine = describeChange(change, metric)

  const scale = niceScale(
    inWindow.map((entry) => entry.value),
    metric.minSpan,
  )
  const valueText = (value: number) => formatValue(value, metric)
  const dayText = (point: Entry) =>
    point.isBaseline
      ? `Starting point, week of ${formatShortDay(point.day)}`
      : `Week of ${formatShortDay(point.day)}`
  const missed = data.notLoggedWeeks

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-4 surface p-5 sm:p-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8"
    >
      <div className="grid content-start gap-1">
        <h3 id={headingId} className="mb-0 eyebrow">
          {metric.label}
        </h3>
        <p className="font-display text-[34px]/none font-medium tracking-[-0.02em] tabular-nums">
          {latest ? formatValue(latest.value, metric) : NOT_LOGGED}
        </p>
        <p className="subtitle">{changeLine}</p>
        {latest && (
          <p className="subtitle text-[13px]">
            {latest.isBaseline ? 'Starting point' : `Week of ${formatShortDay(latest.day)}`}
          </p>
        )}
      </div>

      <figure className="m-0 grid min-w-0 gap-2">
        {inWindow.length === 0 ? (
          <div className="grid min-h-32 content-center rounded-2xl bg-soft/60 p-5">
            <p className="subtitle">
              {all.length === 0
                ? `${NOT_LOGGED} yet. Add a weekly entry and the line starts here.`
                : `Nothing in ${words}. Try a longer range.`}
            </p>
          </div>
        ) : (
          <LineChart
            label={`${metric.label} over time`}
            all={all}
            window={window}
            scale={scale}
            gapDays={GAP_DAYS}
            valueText={valueText}
            dayText={dayText}
            changeText={(point) => pointChange(point, metric)}
          />
        )}
        {inWindow.length > 0 && (
          <figcaption className="subtitle text-[13px]">
            {`${metric.label} by week, ${formatShortDay(window.from)} to ${formatShortDay(window.to)}.`}
            {missed > 0 && ` ${missed} ${missed === 1 ? 'week' : 'weeks'} not logged.`}
          </figcaption>
        )}

        {/* The same values as a table, for screen readers. The drawing is hidden from them. */}
        {inWindow.length > 0 && (
          <div className="sr-only">
            <table>
              <caption>{`${metric.label} by week, ${words}`}</caption>
              <thead>
                <tr>
                  <th scope="col">Week</th>
                  <th scope="col">{metric.label}</th>
                  <th scope="col">Change from the entry before</th>
                </tr>
              </thead>
              <tbody>
                {entriesIn(all, window).map((point) => (
                  <tr key={point.day}>
                    <th scope="row">{dayText(point)}</th>
                    <td>{valueText(point.value)}</td>
                    <td>{pointChange(point, metric)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </figure>
    </section>
  )
}

/**
 * "Body trends": a private line for weight, waist and body fat over the selected range, all in
 * view at once. The words say lower or higher, never better or worse, and the lines carry no colour
 * judgement. A week that was not logged is a dashed bridge, never a drop to zero.
 */
export function BodyTrends({
  rows,
  window,
  range,
}: {
  rows: BodyCheckin[]
  window: DayWindow
  range: RangeKey
}) {
  return (
    <section aria-labelledby="progress-trends-heading" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="progress-trends-heading" className="mb-0">
          Body trends
        </h2>
        <Badge variant="neutral" className="gap-1.5">
          <Lock className="size-3" aria-hidden="true" />
          Only you can see these
        </Badge>
      </div>
      {TREND_METRICS.map((metric) => (
        <MetricCard
          key={metric.key}
          rows={rows}
          metricKey={metric.key}
          window={window}
          range={range}
        />
      ))}
    </section>
  )
}
