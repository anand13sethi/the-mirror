import { useChartWidth } from '../use-chart-width'
import { ChartFrame, ChartLegend, type LegendItem } from './ChartFrame'
import type { DayWindow } from '../ranges'
import { barGeometry, type BarSlot, type YScale } from '../series'

const BOX = { padLeft: 40, padRight: 14, padTop: 14, padBottom: 26 }

/** A bar with the words that go with it. */
export type Bar = BarSlot & {
  /** Whether the value reaches the target. Null when nothing was logged. */
  met: boolean | null
  /** The tooltip's lines, the first one in bold. */
  lines: string[]
  /** The whole bar in one sentence, for the status line. */
  spoken: string
}

type Props = {
  label: string
  window: DayWindow
  bars: readonly Bar[]
  scale: YScale
  target: { value: number; label: string }
  /** What the "met" key says: "7h or more". */
  metKey: string
  belowKey: string
  height?: number
}

function legend(metKey: string, belowKey: string, targetLabel: string): LegendItem[] {
  return [
    {
      key: 'met',
      label: metKey,
      mark: <rect x="4" y="0" width="10" height="10" rx="2" className="fill-moss" />,
    },
    {
      key: 'below',
      label: belowKey,
      mark: (
        <rect
          x="4"
          y="0"
          width="10"
          height="10"
          rx="2"
          className="fill-muted-foreground"
          opacity="0.45"
        />
      ),
    },
    {
      key: 'not-logged',
      label: 'Not logged',
      mark: (
        <rect
          x="4.5"
          y="1"
          width="9"
          height="8"
          rx="2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="2.5 2"
          opacity="0.6"
        />
      ),
    },
    {
      key: 'target',
      label: `${targetLabel} target`,
      mark: (
        <line
          x1="1"
          x2="17"
          y1="5"
          y2="5"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="3 3"
        />
      ),
    },
  ]
}

/**
 * Bars over time in plain SVG, from zero, with the target as a dashed line. A bar that reaches
 * the target is moss, one below it is grey, and a slot with nothing logged is a short dashed
 * outline (never a bar of zero). The tooltip and the arrow keys work as on the line charts.
 */
export function BarChart({
  label,
  window,
  bars,
  scale,
  target,
  metKey,
  belowKey,
  height = 176,
}: Props) {
  const { ref, width } = useChartWidth()
  const geometry = barGeometry(bars, window, scale, { width, height, ...BOX }, target.value)
  const { rects } = geometry

  return (
    <div ref={ref} className="grid w-full min-w-0 gap-2">
      <ChartFrame
        label={label}
        width={width}
        height={height}
        xs={rects.map((rect) => rect.center)}
        anchorY={(index) => rects[index]?.y ?? 0}
        describe={(index) => bars[index]?.spoken ?? ''}
        tooltip={(index) => {
          const lines = bars[index]?.lines ?? []
          return lines.map((line, position) =>
            position === 0 ? (
              <p key={line} className="m-0 text-[14px]/[1.3] font-semibold">
                {line}
              </p>
            ) : (
              <p key={line} className="m-0 opacity-80">
                {line}
              </p>
            ),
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
            {rects.map((rect, index) => {
              const bar = bars[index]
              if (!bar) return null
              if (rect.empty) {
                return (
                  <rect
                    key={bar.start}
                    x={rect.x}
                    y={rect.y}
                    width={rect.width}
                    height={rect.height}
                    rx={Math.min(2, rect.width / 2)}
                    fill="none"
                    className="stroke-muted-foreground"
                    strokeWidth={1}
                    strokeDasharray="2 2"
                    opacity={0.7}
                  />
                )
              }
              return (
                <rect
                  key={bar.start}
                  x={rect.x}
                  y={rect.y}
                  width={rect.width}
                  height={rect.height}
                  rx={Math.min(2, rect.width / 2)}
                  className={bar.met ? 'fill-moss' : 'fill-muted-foreground'}
                  opacity={bar.met ? 1 : 0.45}
                />
              )
            })}
            {geometry.targetY !== null && (
              <g>
                <line
                  x1={geometry.left}
                  x2={geometry.right}
                  y1={geometry.targetY}
                  y2={geometry.targetY}
                  className="stroke-foreground"
                  strokeWidth={1.25}
                  strokeDasharray="4 4"
                />
                <text
                  x={geometry.right}
                  y={geometry.targetY - 5}
                  textAnchor="end"
                  className="fill-foreground stroke-card text-[12px] font-medium [paint-order:stroke]"
                  strokeWidth={3}
                >
                  {target.label} target
                </text>
              </g>
            )}
            {active !== null && rects[active] && (
              <rect
                x={rects[active].x - 1.5}
                y={rects[active].y - 1.5}
                width={rects[active].width + 3}
                height={rects[active].height + 3}
                rx={3}
                fill="none"
                className="stroke-foreground"
                strokeWidth={1.5}
              />
            )}
          </>
        )}
      </ChartFrame>
      <ChartLegend items={legend(metKey, belowKey, target.label)} />
    </div>
  )
}
