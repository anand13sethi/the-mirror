import type { DailyCheckin } from '@/features/checkins'
import { formatHistoryDay } from '../history'
import {
  bucketWords,
  habitBuckets,
  habitValue,
  HABITS,
  type HabitBucket,
  type HabitKey,
} from '../habits'
import type { DayWindow } from '../ranges'
import { zeroScale } from '../series'
import { formatShortDay } from '../summary'
import { BarChart, type Bar } from './BarChart'

/** How a bucket's days read: "Tue 15 Dec" for a day, "7 to 13 Dec" for a week. */
function bucketLabel(bucket: HabitBucket): string {
  return bucket.start === bucket.end
    ? formatHistoryDay(bucket.start)
    : `${formatShortDay(bucket.start)} to ${formatShortDay(bucket.end)}`
}

function toBar(bucket: HabitBucket, key: HabitKey): Bar {
  const habit = HABITS[key]
  const label = bucketLabel(bucket)
  const spoken = bucketWords(bucket, habit, label)
  if (bucket.value === null) {
    return {
      start: bucket.start,
      end: bucket.end,
      value: null,
      met: null,
      lines: ['Not logged', label],
      spoken,
    }
  }
  const isDay = bucket.start === bucket.end
  const value = habitValue(bucket.value, habit)
  const standing = `${bucket.met ? 'At or above' : 'Below'} the ${habit.targetLabel} target`
  return {
    start: bucket.start,
    end: bucket.end,
    value: bucket.value,
    met: bucket.met,
    lines: isDay
      ? [value, label, standing]
      : [`${value} average`, label, `${bucket.logged} of ${bucket.days} days logged`, standing],
    spoken,
  }
}

/**
 * One habit over the window as bars: a day each for a short range, a week each (the average of
 * the days logged) for a long one. The caption says which, and a table carries the same facts.
 */
export function HabitBars({
  habitKey,
  rows,
  window,
  today,
}: {
  habitKey: HabitKey
  rows: readonly DailyCheckin[]
  window: DayWindow
  today: string
}) {
  const habit = HABITS[habitKey]
  const buckets = habitBuckets(rows, habit, window, today)
  const bars = buckets.map((bucket) => toBar(bucket, habitKey))
  const values = buckets.flatMap((bucket) => (bucket.value === null ? [] : [bucket.value]))
  const scale = zeroScale(values, habit.target)
  const weekly = buckets.some((bucket) => bucket.start !== bucket.end)
  const notLogged = buckets.filter((bucket) => bucket.value === null).length
  const unit = weekly ? 'week' : 'day'

  return (
    <figure className="m-0 grid min-w-0 gap-2">
      <BarChart
        label={`${habit.label} ${weekly ? 'by week' : 'by day'}`}
        window={window}
        bars={bars}
        scale={scale}
        target={{ value: habit.target, label: habit.targetLabel }}
        metKey={`${habit.targetLabel} or more`}
        belowKey={`Under ${habit.targetLabel}`}
      />
      <figcaption className="subtitle text-[13px]">
        {weekly
          ? `Each bar is one week: the average of the days logged, ${formatShortDay(window.from)} to ${formatShortDay(window.to)}.`
          : `One bar a day, ${formatShortDay(window.from)} to ${formatShortDay(window.to)}.`}
        {notLogged > 0 &&
          ` ${notLogged} ${notLogged === 1 ? unit : `${unit}s`} with nothing logged, drawn as dashed outlines.`}
      </figcaption>

      <div className="sr-only">
        <table>
          <caption>{`${habit.label} ${weekly ? 'by week' : 'by day'}, ${habit.targetLabel} target`}</caption>
          <thead>
            <tr>
              <th scope="col">{weekly ? 'Week' : 'Day'}</th>
              <th scope="col">{habit.label}</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.start}>
                <th scope="row">{bar.lines[1] ?? bar.start}</th>
                <td>{bar.spoken}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
