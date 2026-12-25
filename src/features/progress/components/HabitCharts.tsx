import type { ReactNode } from 'react'
import type { DailyCheckin } from '@/features/checkins'
import type { HistoryWeek } from '../history'
import { rangeInfo, type DayWindow, type RangeKey } from '../ranges'
import { TARGETS } from '../summary'
import { HabitBars } from './HabitBars'
import { PastWeeksStrip } from './PastWeeksStrip'
import { WorkoutChart } from './WorkoutChart'

function Card({
  id,
  title,
  rule,
  children,
}: {
  id: string
  title: string
  rule: string
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid gap-4 surface p-5 sm:p-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8"
    >
      <div className="grid content-start gap-1">
        <h3 id={id} className="mb-0 font-display text-[20px]/tight font-medium">
          {title}
        </h3>
        <p className="subtitle">{rule}</p>
      </div>
      {children}
    </section>
  )
}

/**
 * "Daily habits": sleep and steps as bars, workouts as a grid, and the published weeks, over the
 * selected range. Days with nothing logged are drawn as dashed outlines and said so: a blank is
 * never a zero. Long ranges are averaged by week, and each chart's caption says so.
 */
export function HabitCharts({
  rows,
  postDays,
  window,
  today,
  range,
  weeks,
}: {
  rows: readonly DailyCheckin[]
  postDays: readonly string[]
  window: DayWindow
  today: string
  range: RangeKey
  weeks: readonly HistoryWeek[]
}) {
  return (
    <section aria-labelledby="progress-habits-heading" className="grid gap-4">
      <div>
        <h2 id="progress-habits-heading" className="mb-0">
          Daily habits
        </h2>
        <p className="subtitle">Your own check-ins over {rangeInfo(range).words}.</p>
      </div>
      <Card
        id="progress-sleep-heading"
        title="Sleep"
        rule={`${TARGETS.sleepHours} hours or more, every night.`}
      >
        <HabitBars habitKey="sleep" rows={rows} window={window} today={today} />
      </Card>
      <Card
        id="progress-steps-heading"
        title="Steps"
        rule={`${TARGETS.stepsK}K or more, on at least ${TARGETS.stepsDays} days a week.`}
      >
        <HabitBars habitKey="steps" rows={rows} window={window} today={today} />
      </Card>
      <Card
        id="progress-workouts-heading"
        title="Workouts"
        rule={`Any day with a workout counts. The target is ${TARGETS.workoutDays} days a week.`}
      >
        <WorkoutChart rows={rows} postDays={postDays} window={window} today={today} />
      </Card>
      <Card
        id="progress-weeks-heading"
        title="Week by week"
        rule="Each published week against the three targets."
      >
        <PastWeeksStrip weeks={weeks} />
      </Card>
    </section>
  )
}
