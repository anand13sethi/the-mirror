import { Check, Minus } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'
import { TARGETS, type DayCell, type DayState, type WeekCounts, type WeekDay } from '../summary'
import { rowStatus, weekRows, type WeekRow } from '../week-rows'

type Target = WeekRow['key']

/** The plain-language rule for each target: what counts, said once. */
const RULES: Record<Target, string> = {
  sleep: `${TARGETS.sleepHours} hours or more, every night.`,
  workout: 'Any day with a workout counts. A workout post counts too.',
  steps: `${TARGETS.stepsK}K or more, on at least ${TARGETS.stepsDays} days.`,
}

/** What a day's state is, in words, for screen readers (and as the marker's text alternative). */
const STATE_WORDS: Record<DayState, string> = {
  met: 'met',
  'not-met': 'not met',
  'not-logged': 'not logged',
  upcoming: 'still to come',
}

/** Units for the value read aloud: "7.5 hours", "9 thousand steps". */
function spokenValue(target: Target, value: string | null): string {
  if (value === null) return ''
  if (target === 'sleep') return `, ${value.replace('h', '')} hours`
  if (target === 'steps') return `, ${value.replace('k', '')} thousand steps`
  return value === 'Post' ? ', a workout post' : ''
}

/**
 * A day's marker. The shape says it as well as the colour: a tick (met), a dash (not met), a
 * dashed ring (not logged) or a small dot (still to come). The words are in the list item's text.
 */
function Marker({ state }: { state: DayState }) {
  if (state === 'met') {
    return (
      <span className="grid size-7 place-items-center rounded-full bg-moss text-white">
        <Check className="size-4" strokeWidth={2.5} />
      </span>
    )
  }
  if (state === 'not-met') {
    return (
      <span className="grid size-7 place-items-center rounded-full bg-soft text-muted-foreground">
        <Minus className="size-4" strokeWidth={2.5} />
      </span>
    )
  }
  if (state === 'not-logged') {
    return <span className="block size-7 rounded-full border-[1.5px] border-dashed border-input" />
  }
  return (
    <span className="grid size-7 place-items-center">
      <span className="size-2 rounded-full bg-muted-soft/45" />
    </span>
  )
}

const RING_SIZE = 64
const RING_STROKE = 6

/**
 * The week's count as a ring: filled as far as the count has come toward the target, full when it
 * is met. The real count is in the middle and is never capped; the ring only stops at full. The
 * words beside it say the same, so the ring is decoration for assistive technology.
 */
function Ring({ count, target }: { count: number; target: number }) {
  const radius = (RING_SIZE - RING_STROKE) / 2
  const circumference = 2 * Math.PI * radius
  const share = Math.min(1, count / target)
  return (
    <span aria-hidden="true" className="relative grid shrink-0 place-items-center">
      <svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
        <circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={radius}
          fill="none"
          className="stroke-soft"
          strokeWidth={RING_STROKE}
        />
        {share > 0 && (
          <circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={radius}
            fill="none"
            className="stroke-moss"
            strokeWidth={RING_STROKE}
            strokeLinecap="round"
            strokeDasharray={`${circumference * share} ${circumference}`}
            transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
          />
        )}
      </svg>
      <span className="absolute font-display text-[22px]/none font-medium tabular-nums">
        {count}
      </span>
    </span>
  )
}

function DayItem({ day, target, cell }: { day: WeekDay; target: Target; cell: DayCell }) {
  const words = `${day.weekday}${day.isToday ? ' (today)' : ''}: ${
    cell.state === 'not-logged' && day.isToday ? 'not logged yet' : STATE_WORDS[cell.state]
  }${spokenValue(target, cell.value)}`
  return (
    <li className="grid min-w-0 justify-items-center gap-1">
      <span className="sr-only">{words}</span>
      <span
        aria-hidden="true"
        className={cn(
          'text-[12px]/none',
          day.isToday ? 'font-semibold text-foreground' : 'text-muted-foreground',
        )}
      >
        {day.weekday}
      </span>
      <span aria-hidden="true" className="block">
        <Marker state={cell.state} />
      </span>
      <span
        aria-hidden="true"
        className="min-h-[12px] text-[12px]/none text-muted-foreground tabular-nums"
      >
        {cell.value ?? (cell.state === 'not-logged' ? '–' : '')}
      </span>
    </li>
  )
}

function Legend() {
  const items: { state: DayState; text: string }[] = [
    { state: 'met', text: 'Met' },
    { state: 'not-met', text: 'Not met' },
    { state: 'not-logged', text: 'Not logged' },
  ]
  return (
    <ul
      aria-hidden="true"
      className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted-foreground"
    >
      {items.map((item) => (
        <li key={item.state} className="flex items-center gap-1.5">
          <span className="scale-[0.6]">
            <Marker state={item.state} />
          </span>
          <span className="-ml-1.5">{item.text}</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * "This week so far": Sleep, Workout and Steps as plain rows. Each has its rule in words, the
 * real count (never capped), and the seven days with what happened on each. The numbers come from
 * `countWeek` and the days from `weekDayStates`, which read the same rows, so they always agree.
 */
export function WeekSection({ counts, days }: { counts: WeekCounts; days: WeekDay[] }) {
  return (
    <section aria-labelledby="progress-week-heading" className="grid content-start gap-5">
      <div>
        <h2 id="progress-week-heading">This week so far</h2>
        {counts.loggedDays === 0 && (
          <p className="subtitle">
            Nothing logged yet this week. Today’s check-in lives on{' '}
            <Link to="/" className="font-medium text-foreground underline underline-offset-4">
              Home
            </Link>
            .
          </p>
        )}
      </div>

      <ul className="grid divide-y divide-border">
        {weekRows(counts).map((row) => (
          <li key={row.key} className="grid gap-3 py-5 first:pt-0">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="mb-0.5 font-display text-[20px]/tight font-medium">{row.label}</h3>
                <p className="subtitle">{RULES[row.key]}</p>
              </div>
              <Ring count={row.count} target={row.target} />
            </div>
            <p className="text-[14px]">
              {row.count} of {row.target} so far
              <span className="text-muted-foreground"> · {rowStatus(row).toLowerCase()}</span>
            </p>
            <ol aria-label={`${row.label} by day`} className="grid grid-cols-7 gap-1">
              {days.map((day) => (
                <DayItem key={day.day} day={day} target={row.key} cell={day[row.key]} />
              ))}
            </ol>
          </li>
        ))}
      </ul>

      <div className="grid gap-2">
        <Legend />
        <p className="subtitle">A day left blank counts as a miss for these targets.</p>
      </div>
    </section>
  )
}
