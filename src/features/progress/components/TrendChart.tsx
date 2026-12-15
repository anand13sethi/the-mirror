import { useEffect, useRef, useState } from 'react'
import { addDays } from '@/features/checkins'
import { formatShortDay } from '../summary'
import { chartGeometry, formatValue, type ChartPoint, type Trend } from '../trends'

const HEIGHT = 168
const FALLBACK_WIDTH = 320
const PAD = { padX: 14, padTop: 26, padBottom: 30 }

/** The width of an element, kept up to date. Falls back to a phone width where nothing can be measured. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(FALLBACK_WIDTH)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.round(entry.contentRect.width)))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

/**
 * Where a point's value label sits: above it, unless the line arrives from or leaves toward
 * somewhere higher, in which case below, so the text never lies on the line.
 */
function labelY(point: ChartPoint, neighbour: ChartPoint | undefined): number {
  const lineIsAbove = neighbour !== undefined && neighbour.y < point.y
  return lineIsAbove ? point.y + 19 : point.y - 11
}

/** "Weight by week, 26 Oct to 7 Dec. 1 week not logged." */
function summary(trend: Trend): string {
  const first = trend.slots[0]
  const last = trend.slots[trend.slots.length - 1]
  const gaps = trend.slots.filter((slot) => slot.value === null).length
  const range =
    first && last ? ` ${formatShortDay(first.weekStart)} to ${formatShortDay(last.weekStart)}.` : ''
  const missing = gaps > 0 ? ` ${gaps} ${gaps === 1 ? 'week' : 'weeks'} not logged.` : ''
  return `${trend.metric.label} by week,${range}${missing}`
}

/**
 * A quiet line chart of one body measure: a thin ink line, small dots, no colour judgement, no
 * animation. A week with no value is a gap in the line. The drawing is hidden from assistive
 * technology; the figure's caption and a visually hidden table carry the same facts in words.
 */
export function TrendChart({ trend }: { trend: Trend }) {
  const { ref, width } = useWidth()
  const geometry = chartGeometry(trend.slots, trend.metric, { width, height: HEIGHT, ...PAD })
  const first = geometry.points[0]
  const last = geometry.points[geometry.points.length - 1]
  const firstSlot = trend.slots[0]
  const lastSlot = trend.slots[trend.slots.length - 1]

  return (
    <figure className="m-0 grid gap-2">
      <div ref={ref} className="w-full">
        <svg
          aria-hidden="true"
          width={width}
          height={HEIGHT}
          viewBox={`0 0 ${width} ${HEIGHT}`}
          className="block max-w-full overflow-visible text-foreground"
        >
          {geometry.segments.map((path) => (
            <path
              key={path}
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {geometry.points.map((point) => (
            <circle
              key={point.weekStart}
              cx={point.x}
              cy={point.y}
              r={point.isBaseline ? 3.5 : 3}
              // The starting point is a ring, so it differs by shape and not only by tone.
              className={point.isBaseline ? 'fill-card stroke-foreground' : 'fill-foreground'}
              strokeWidth={point.isBaseline ? 1.5 : 0}
            />
          ))}
          {first && (
            <text
              x={first.x}
              y={labelY(first, geometry.points[1])}
              textAnchor={first.x < 40 ? 'start' : 'middle'}
              className="fill-muted-foreground text-[12px]"
            >
              {formatValue(first.value, trend.metric)}
            </text>
          )}
          {last && last !== first && (
            <text
              x={last.x}
              y={labelY(last, geometry.points[geometry.points.length - 2])}
              textAnchor={width - last.x < 40 ? 'end' : 'middle'}
              className="fill-foreground text-[12px] font-semibold"
            >
              {formatValue(last.value, trend.metric)}
            </text>
          )}
        </svg>
      </div>

      <div
        className="flex justify-between gap-3 text-[12px] text-muted-foreground"
        aria-hidden="true"
      >
        <span>
          {firstSlot?.isBaseline
            ? 'Start'
            : `Week of ${formatShortDay(firstSlot?.weekStart ?? '')}`}
        </span>
        <span>{`Week of ${formatShortDay(lastSlot?.weekStart ?? '')}`}</span>
      </div>

      <figcaption className="subtitle">{summary(trend)}</figcaption>

      {/* The same values as a table, for screen readers. The drawing above is hidden from them. */}
      <table className="sr-only">
        <caption>{`${trend.metric.label} by week`}</caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">{trend.metric.label}</th>
          </tr>
        </thead>
        <tbody>
          {trend.slots.map((slot) => (
            <tr key={slot.weekStart}>
              <th scope="row">
                {formatShortDay(slot.weekStart)} to {formatShortDay(addDays(slot.weekStart, 6))}
                {slot.isBaseline ? ' (starting point)' : ''}
              </th>
              <td>{formatValue(slot.value, trend.metric)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
