import { useChartWidth } from '../use-chart-width'
import { ChartFrame, ChartLegend, type LegendItem } from './ChartFrame'
import type { DayWindow } from '../ranges'
import {
  lineGeometry,
  missingMarks,
  type LineBox,
  type PlotPoint,
  type SeriesPoint,
  type YScale,
} from '../series'

const BOX = { padLeft: 40, padRight: 14, padTop: 14, padBottom: 26 }

type Props = {
  /** The chart's name for assistive technology: "Weight over time". */
  label: string
  /** Every entry, so an entry can be compared with the one before the window. */
  all: readonly SeriesPoint[]
  window: DayWindow
  scale: YScale
  height?: number
  /** Entries more than this many days apart are joined by a dashed bridge. */
  gapDays: number
  /** The value in words: "80.7 kg". */
  valueText: (value: number) => string
  /** What the tooltip says about the day: "Week of 7 Dec". */
  dayText: (point: PlotPoint) => string
  /** What the tooltip says about the change from the entry before, or null for nothing. */
  changeText: (point: PlotPoint) => string | null
  /** What a dot is, in the key under the chart. */
  legendLabel?: string
}

/** The legend items that apply: a key is only drawn for a mark that is on the chart. */
function lineLegend(notLogged: boolean, baseline: boolean, loggedLabel = 'Logged'): LegendItem[] {
  const items: LegendItem[] = [
    {
      key: 'logged',
      label: loggedLabel,
      mark: (
        <>
          <line x1="1" x2="17" y1="5" y2="5" stroke="currentColor" strokeWidth="1.75" />
          <circle cx="9" cy="5" r="3" fill="currentColor" />
        </>
      ),
    },
  ]
  if (baseline) {
    items.push({
      key: 'baseline',
      label: 'Starting point',
      mark: (
        <circle
          cx="9"
          cy="5"
          r="3.5"
          className="fill-card"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      ),
    })
  }
  if (notLogged) {
    items.push({
      key: 'not-logged',
      label: 'Not logged',
      mark: (
        <>
          <line
            x1="1"
            x2="17"
            y1="5"
            y2="5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="3 3"
            opacity="0.6"
          />
          <circle
            cx="9"
            cy="5"
            r="3"
            className="fill-card"
            stroke="currentColor"
            strokeWidth="1.25"
            opacity="0.7"
          />
        </>
      ),
    })
  }
  return items
}

/**
 * A quiet line over time, drawn in plain SVG: a thin ink line with small dots, gridlines with
 * their values, date labels that fit the width, and a dashed bridge with hollow marks across weeks
 * that were not logged. A missing value is never drawn as zero. One tab stop; the arrow keys
 * move between entries and the tooltip follows. The chart's table (sr-only) is added by its card.
 */
export function LineChart({
  label,
  all,
  window,
  scale,
  height = 196,
  gapDays,
  valueText,
  dayText,
  changeText,
  legendLabel,
}: Props) {
  const { ref, width } = useChartWidth()
  const box: LineBox = { width, height, ...BOX }
  const geometry = lineGeometry(all, window, scale, box, gapDays)
  const { points } = geometry
  const marks = missingMarks(points)
  const radius = points.length > 40 ? 2 : 3

  return (
    <div ref={ref} className="grid w-full min-w-0 gap-2">
      <ChartFrame
        label={label}
        width={width}
        height={height}
        xs={points.map((point) => point.x)}
        anchorY={(index) => points[index]?.y ?? 0}
        describe={(index) => {
          const point = points[index]
          if (!point) return ''
          const change = changeText(point)
          return `${dayText(point)}: ${valueText(point.value)}.${change ? ` ${change}.` : ''}`
        }}
        tooltip={(index) => {
          const point = points[index]
          if (!point) return null
          const change = changeText(point)
          return (
            <>
              <p className="m-0 text-[14px]/[1.3] font-semibold">{valueText(point.value)}</p>
              <p className="m-0 opacity-80">{dayText(point)}</p>
              {change && <p className="m-0 mt-0.5 opacity-80">{change}</p>}
            </>
          )
        }}
      >
        {(active) => (
          <>
            {geometry.grid.map((line) => (
              <g key={line.y}>
                <line
                  x1={geometry.left}
                  x2={geometry.right}
                  y1={line.y}
                  y2={line.y}
                  className="stroke-border"
                  strokeWidth={1}
                />
                <text
                  x={geometry.left - 8}
                  y={line.y + 4}
                  textAnchor="end"
                  className="fill-muted-foreground text-[12px] tabular-nums"
                >
                  {line.label}
                </text>
              </g>
            ))}
            <line
              x1={geometry.left}
              x2={geometry.right}
              y1={geometry.axisY}
              y2={geometry.axisY}
              className="stroke-border"
              strokeWidth={1}
            />
            {geometry.ticks.map((tick) => (
              <text
                key={tick.x}
                x={tick.x}
                y={geometry.axisY + 17}
                textAnchor={
                  tick.x - geometry.left < 18
                    ? 'start'
                    : geometry.right - tick.x < 18
                      ? 'end'
                      : 'middle'
                }
                className="fill-muted-foreground text-[12px]"
              >
                {tick.label}
              </text>
            ))}
            {active !== null && points[active] && (
              <line
                x1={points[active].x}
                x2={points[active].x}
                y1={BOX.padTop}
                y2={geometry.axisY}
                className="stroke-muted-foreground"
                strokeWidth={1}
                strokeDasharray="2 3"
              />
            )}
            {geometry.bridges.map((bridge) => (
              <path
                key={bridge}
                d={bridge}
                fill="none"
                className="stroke-muted-foreground"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                strokeLinecap="round"
              />
            ))}
            {geometry.solid.map((path) => (
              <path
                key={path}
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {marks.map((mark) => (
              <circle
                key={`${mark.x}-${mark.y}`}
                cx={mark.x}
                cy={mark.y}
                r={3}
                className="fill-card stroke-muted-foreground"
                strokeWidth={1.25}
              />
            ))}
            {points.map((point) => (
              <circle
                key={point.day}
                cx={point.x}
                cy={point.y}
                r={point.isBaseline ? radius + 0.5 : radius}
                // The starting point is a ring, so it differs by shape and not only by tone.
                className={point.isBaseline ? 'fill-card stroke-foreground' : 'fill-foreground'}
                strokeWidth={point.isBaseline ? 1.5 : 0}
              />
            ))}
            {active !== null && points[active] && (
              <circle
                cx={points[active].x}
                cy={points[active].y}
                r={6}
                className="fill-none stroke-foreground"
                strokeWidth={1.5}
              />
            )}
          </>
        )}
      </ChartFrame>
      <ChartLegend
        items={lineLegend(
          marks.length > 0,
          points.some((point) => point.isBaseline),
          legendLabel,
        )}
      />
    </div>
  )
}
