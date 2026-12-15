import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { TARGETS, type WeekCounts } from '../summary'

const WEEK_DAYS = 7

type TargetRow = {
  key: string
  label: string
  target: string
  count: number
  of: number
}

/**
 * The three daily targets, counted for this IST week from the caller's own rows. These are the
 * caller's own numbers: the group report and the leaderboard are a later feature.
 */
export function WeekTargetsCard({ counts }: { counts: WeekCounts }) {
  const rows: TargetRow[] = [
    {
      key: 'sleep',
      label: 'Sleep',
      target: `${TARGETS.sleepHours} hours or more, every day`,
      count: counts.sleepDays,
      of: WEEK_DAYS,
    },
    {
      key: 'workout',
      label: 'Workout',
      target: `Yes on ${TARGETS.workoutDays} or more days. A workout post counts as a yes.`,
      count: counts.workoutDays,
      of: TARGETS.workoutDays,
    },
    {
      key: 'steps',
      label: 'Steps',
      target: `${TARGETS.stepsK} thousand or more on ${TARGETS.stepsDays} or more days`,
      count: counts.stepsDays,
      of: TARGETS.stepsDays,
    },
  ]

  return (
    <Card>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>This week</CardTitle>
          <p className="subtitle">
            Your own numbers, Monday to Sunday (IST). A blank counts as a miss.
          </p>
        </div>
      </CardHeader>

      {counts.loggedDays === 0 && (
        <p className="mb-3 text-[13px] text-muted-foreground">No check-ins saved this week yet.</p>
      )}

      <ul className="grid divide-y divide-border">
        {rows.map((row) => {
          const met = row.count >= row.of
          return (
            <li key={row.key} className="grid gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] font-semibold">{row.label}</span>
                <span className="text-[14px]">
                  {Math.min(row.count, row.of)} of {row.of} days
                </span>
              </div>
              <p className="subtitle">Target: {row.target}</p>
              {met && (
                <div>
                  <Badge variant="success">Target met</Badge>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
