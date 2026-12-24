import { addDays, type DailyCheckin } from '@/features/checkins'
import { formatShortDay, TARGETS } from '../summary'
import { workoutWeeks, type GridState, type WorkoutWeek } from '../week-grid'
import type { DayWindow } from '../ranges'
import { zeroScale } from '../series'
import { BarChart, type Bar } from './BarChart'
import { useChartWidth } from '../use-chart-width'
import { ChartFrame, ChartLegend, type LegendItem } from './ChartFrame'

/** Up to this many weeks the workouts are a grid of days; beyond it, a bar for each week. */
export const GRID_MAX_WEEKS = 14

const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const
const PAD_LEFT = 26
const PAD_RIGHT = 8
const LABEL_ROOM = 24
const GAP = 3

/** The days of a week in words for a tooltip: "3 workouts" with the count of days not logged. */
function weekLines(week: WorkoutWeek): string[] {
  const notLogged = week.days.filter((day) => day.state === 'not-logged').length
  const lines = [
    `${week.count} ${week.count === 1 ? 'workout' : 'workouts'}`,
    `${formatShortDay(week.weekStart)} to ${formatShortDay(addDays(week.weekStart, 6))}`,
  ]
  if (notLogged > 0) lines.push(`${notLogged} ${notLogged === 1 ? 'day' : 'days'} not logged`)
  return lines
}

function spokenWeek(week: WorkoutWeek): string {
  const lines = weekLines(week)
  return `Week of ${formatShortDay(week.weekStart)}: ${lines[0]}${lines[2] ? `, ${lines[2]}` : ''}.`
}

const LEGEND: LegendItem[] = [
  {
    key: 'met',
    label: 'Workout',
    mark: <rect x="4" y="0" width="10" height="10" rx="2.5" className="fill-moss" />,
  },
  {
    key: 'not-met',
    label: 'No workout',
    mark: (
      <rect
        x="4"
        y="0.5"
        width="10"
        height="9"
        rx="2.5"
        className="fill-soft stroke-border"
        strokeWidth="1"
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
        rx="2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeDasharray="2.5 2"
        opacity="0.6"
      />
    ),
  },
]

function Cell({ x, y, size, state }: { x: number; y: number; size: number; state: GridState }) {
  if (state === 'outside') return null
  if (state === 'upcoming') {
    return (
      <circle
        cx={x + size / 2}
        cy={y + size / 2}
        r={1.5}
        className="fill-muted-foreground"
        opacity={0.4}
      />
    )
  }
  if (state === 'met') {
    return <rect x={x} y={y} width={size} height={size} rx={4} className="fill-moss" />
  }
  if (state === 'not-met') {
    return (
      <rect
        x={x}
        y={y}
        width={size}
        height={size}
        rx={4}
        className="fill-soft stroke-border"
        strokeWidth={1}
      />
    )
  }
  return (
    <rect
      x={x + 0.5}
      y={y + 0.5}
      width={size - 1}
      height={size - 1}
      rx={4}
      fill="none"
      className="stroke-muted-foreground"
      strokeWidth={1}
      strokeDasharray="3 2.5"
      opacity={0.7}
    />
  )
}

/** One column a week and one row a weekday: the workout days of a few weeks, at a glance. */
function WorkoutGrid({ weeks }: { weeks: WorkoutWeek[] }) {
  const { ref, width } = useChartWidth()
  const columns = weeks.length
  const inner = width - PAD_LEFT - PAD_RIGHT
  const cell = Math.max(10, Math.min(30, Math.floor((inner - GAP * (columns - 1)) / columns)))
  const step = cell + GAP
  const height = 7 * step - GAP + LABEL_ROOM
  const centers = weeks.map((_, index) => PAD_LEFT + index * step + cell / 2)
  const every = Math.max(1, Math.ceil(56 / step))

  return (
    <div ref={ref} className="grid w-full min-w-0 gap-2">
      <ChartFrame
        label="Workout days by week"
        width={width}
        height={height}
        xs={centers}
        anchorY={() => 0}
        describe={(index) => (weeks[index] ? spokenWeek(weeks[index]) : '')}
        tooltip={(index) =>
          (weeks[index] ? weekLines(weeks[index]) : []).map((line, position) => (
            <p
              key={line}
              className={position === 0 ? 'm-0 text-[14px]/[1.3] font-semibold' : 'm-0 opacity-80'}
            >
              {line}
            </p>
          ))
        }
      >
        {(active) => (
          <>
            {WEEKDAY_INITIALS.map((initial, row) => (
              <text
                // The row is the weekday's position, so the repeated T and S are distinct keys.
                key={`${initial}-${row}`}
                x={PAD_LEFT - 8}
                y={row * step + cell / 2 + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[12px]"
              >
                {initial}
              </text>
            ))}
            {weeks.map((week, column) => (
              <g key={week.weekStart}>
                {week.days.map((day, row) => (
                  <Cell
                    key={day.day}
                    x={PAD_LEFT + column * step}
                    y={row * step}
                    size={cell}
                    state={day.state}
                  />
                ))}
                {column % every === 0 && (
                  <text
                    x={PAD_LEFT + column * step}
                    y={7 * step - GAP + 17}
                    textAnchor="start"
                    className="fill-muted-foreground text-[12px]"
                  >
                    {formatShortDay(week.weekStart)}
                  </text>
                )}
              </g>
            ))}
            {active !== null && (
              <rect
                x={PAD_LEFT + active * step - 2}
                y={-2}
                width={cell + 4}
                height={7 * step - GAP + 4}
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
  )
}

/** A week as a bar of workout days, for ranges too long for a grid. A week with nothing logged is null. */
function weekBars(weeks: WorkoutWeek[], window: DayWindow): Bar[] {
  return weeks.map((week) => {
    const logged = week.days.some((day) => day.state === 'met' || day.state === 'not-met')
    const start = week.weekStart < window.from ? window.from : week.weekStart
    const last = addDays(week.weekStart, 6)
    const end = last > window.to ? window.to : last
    const lines = weekLines(week)
    const spoken = spokenWeek(week)
    if (!logged) {
      return { start, end, value: null, met: null, lines: ['Not logged', lines[1] ?? ''], spoken }
    }
    const standing =
      week.count >= TARGETS.workoutDays
        ? `At or above ${TARGETS.workoutDays} days`
        : `Below ${TARGETS.workoutDays} days`
    return {
      start,
      end,
      value: week.count,
      met: week.count >= TARGETS.workoutDays,
      lines: [...lines.slice(0, 2), standing],
      spoken,
    }
  })
}

/**
 * Workouts over the window. A few weeks are a grid of days (a column a week); a longer range is a
 * bar for each week with the 3 days target drawn across. Both use the same count as the week's
 * rows (a yes or a workout post), so they always agree with "This week so far".
 */
export function WorkoutChart({
  rows,
  postDays,
  window,
  today,
}: {
  rows: readonly DailyCheckin[]
  postDays: readonly string[]
  window: DayWindow
  today: string
}) {
  const weeks = workoutWeeks(rows, postDays, window, today)
  const asGrid = weeks.length <= GRID_MAX_WEEKS
  const bars = weekBars(weeks, window)
  const scale = zeroScale(
    bars.flatMap((bar) => (bar.value === null ? [] : [bar.value])),
    TARGETS.workoutDays,
  )

  return (
    <figure className="m-0 grid min-w-0 gap-2">
      {asGrid ? (
        <WorkoutGrid weeks={weeks} />
      ) : (
        <BarChart
          label="Workout days by week"
          window={window}
          bars={bars}
          scale={scale}
          target={{ value: TARGETS.workoutDays, label: `${TARGETS.workoutDays} days` }}
          metKey={`${TARGETS.workoutDays} days or more`}
          belowKey={`Under ${TARGETS.workoutDays} days`}
        />
      )}
      <figcaption className="subtitle text-[13px]">
        {asGrid
          ? 'A column for each week, Monday at the top. A day with a workout post counts.'
          : 'Each bar is the number of days with a workout in one week.'}
      </figcaption>

      <div className="sr-only">
        <table>
          <caption>Workout days by week</caption>
          <thead>
            <tr>
              <th scope="col">Week</th>
              <th scope="col">Workout days</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.weekStart}>
                <th scope="row">{`${formatShortDay(week.weekStart)} to ${formatShortDay(addDays(week.weekStart, 6))}`}</th>
                <td>{spokenWeek(week)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
