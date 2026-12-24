import type { HistoryWeek } from '../history'
import { pastWeekMarks, type GridState, type TargetKey } from '../week-grid'
import { formatShortDay } from '../summary'
import { useChartWidth } from '../use-chart-width'
import { ChartFrame, ChartLegend, type LegendItem } from './ChartFrame'

/** The most weeks the strip shows. Beyond it a mark is too small to read. */
export const STRIP_MAX_WEEKS = 26

const ROWS: { key: TargetKey; label: string }[] = [
  { key: 'sleep', label: 'Sleep' },
  { key: 'workout', label: 'Workout' },
  { key: 'steps', label: 'Steps' },
]
const PAD_LEFT = 62
const PAD_RIGHT = 6
const ROW_STEP = 22
const LABEL_ROOM = 22

const LEGEND: LegendItem[] = [
  { key: 'met', label: 'Target met', mark: <circle cx="9" cy="5" r="4.5" className="fill-moss" /> },
  {
    key: 'not-met',
    label: 'Not met',
    mark: <circle cx="9" cy="5" r="4" className="fill-soft stroke-border" strokeWidth="1" />,
  },
  {
    key: 'not-logged',
    label: 'No report',
    mark: (
      <circle
        cx="9"
        cy="5"
        r="4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeDasharray="2.5 2"
        opacity="0.6"
      />
    ),
  },
]

function Mark({ cx, cy, r, state }: { cx: number; cy: number; r: number; state: GridState }) {
  if (state === 'met') return <circle cx={cx} cy={cy} r={r} className="fill-moss" />
  if (state === 'not-met') {
    return (
      <circle cx={cx} cy={cy} r={r - 0.5} className="fill-soft stroke-border" strokeWidth={1} />
    )
  }
  if (state === 'upcoming') {
    return <circle cx={cx} cy={cy} r={1.5} className="fill-muted-foreground" opacity={0.4} />
  }
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r - 0.5}
      fill="none"
      className="stroke-muted-foreground"
      strokeWidth={1}
      strokeDasharray="2.5 2"
      opacity={0.7}
    />
  )
}

/**
 * The published weeks as three marks each (sleep, workout, steps), oldest on the left, with the
 * streak above. The marks come from the caller's own published line only; a week with no report is
 * a dashed ring, not a miss. The count in each week is in its tooltip and in the table.
 */
export function PastWeeksStrip({ weeks }: { weeks: readonly HistoryWeek[] }) {
  const { ref, width } = useChartWidth()
  const marks = pastWeekMarks(weeks.slice(0, STRIP_MAX_WEEKS))
  const columns = Math.max(1, marks.length)
  const step = Math.min(28, (width - PAD_LEFT - PAD_RIGHT) / columns)
  const r = Math.max(3, Math.min(9, step / 2 - 1.5))
  const height = ROWS.length * ROW_STEP + LABEL_ROOM
  const centers = marks.map((_, index) => PAD_LEFT + index * step + step / 2)
  const every = Math.max(1, Math.ceil(56 / step))

  const newest = weeks.find((week) => week.report !== null)
  const streak = newest?.report?.streak ?? 0
  const streakText =
    newest === undefined
      ? 'No published weeks yet. The first report is published on a Sunday night.'
      : streak === 0
        ? 'No streak running.'
        : `Streak: ${streak} ${streak === 1 ? 'week' : 'weeks'} in a row.`

  if (marks.length === 0) {
    return <p className="subtitle">{streakText}</p>
  }

  return (
    <figure className="m-0 grid min-w-0 gap-2">
      <p className="m-0 text-[14px] font-medium">{streakText}</p>
      <div ref={ref} className="grid w-full min-w-0 gap-2">
        <ChartFrame
          label="Targets by published week"
          width={width}
          height={height}
          xs={centers}
          anchorY={() => 0}
          describe={(index) => {
            const mark = marks[index]
            return mark ? `${mark.range}: ${mark.detail}` : ''
          }}
          tooltip={(index) => {
            const mark = marks[index]
            if (!mark) return null
            return (
              <>
                <p className="m-0 text-[14px]/[1.3] font-semibold">{mark.range}</p>
                <p className="m-0 opacity-80">{mark.detail}</p>
              </>
            )
          }}
        >
          {(active) => (
            <>
              {ROWS.map((row, rowIndex) => (
                <text
                  key={row.key}
                  x={PAD_LEFT - 10}
                  y={rowIndex * ROW_STEP + ROW_STEP / 2 + 4}
                  textAnchor="end"
                  className="fill-muted-foreground text-[12px]"
                >
                  {row.label}
                </text>
              ))}
              {marks.map((mark, column) => (
                <g key={mark.weekStart}>
                  {ROWS.map((row, rowIndex) => (
                    <Mark
                      key={row.key}
                      cx={centers[column] ?? 0}
                      cy={rowIndex * ROW_STEP + ROW_STEP / 2}
                      r={r}
                      state={mark.marks[row.key]}
                    />
                  ))}
                  {column % every === 0 && (
                    <text
                      x={centers[column] ?? 0}
                      y={ROWS.length * ROW_STEP + 14}
                      textAnchor="start"
                      className="fill-muted-foreground text-[12px]"
                    >
                      {formatShortDay(mark.weekStart)}
                    </text>
                  )}
                </g>
              ))}
              {active !== null && (
                <rect
                  x={(centers[active] ?? 0) - step / 2 + 1}
                  y={-3}
                  width={Math.max(0, step - 2)}
                  height={ROWS.length * ROW_STEP + 3}
                  rx={6}
                  fill="none"
                  className="stroke-foreground"
                  strokeWidth={1.5}
                />
              )}
            </>
          )}
        </ChartFrame>
        <ChartLegend items={LEGEND} />
      </div>

      <div className="sr-only">
        <table>
          <caption>Targets by published week</caption>
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {[...marks].reverse().map((mark) => (
              <tr key={mark.weekStart}>
                <th scope="row">{mark.range}</th>
                <td>{mark.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
