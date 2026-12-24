import { Lock, Target } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import {
  istDay,
  istWeekStart,
  useBodyCheckins,
  useDailyCheckinHistory,
  useWorkoutPostDaysInRange,
} from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  goalPeriod,
  goalSentence,
  habitGoalProgress,
  weightGoalProgress,
  weightGoalWords,
} from '../goals'
import { isHabitGoalKind } from '../goal-kinds'
import { useDeleteGoal, useGoal } from '../hooks/use-progress'
import { formatShortDay } from '../summary'
import type { Goal } from '../types'
import { GoalForm } from './GoalForm'

/** A thin bar for a share from 0 to 1. The words beside it carry the same, so it is decoration. */
function ShareBar({ share }: { share: number }) {
  return (
    <div aria-hidden="true" className="h-2 overflow-hidden rounded-pill bg-soft">
      <div
        className="h-full rounded-pill bg-moss"
        style={{ width: `${Math.round(share * 100)}%` }}
      />
    </div>
  )
}

function HabitProgress({ goal, today }: { goal: Goal; today: string }) {
  // From the Monday of the week the goal began in, so that week's days are all there.
  const from = istWeekStart(goal.startsOn)
  const daily = useDailyCheckinHistory(true, from, today)
  const posts = useWorkoutPostDaysInRange(goal.kind === 'workout_days', from, today)
  if (daily.isError || posts.isError) {
    return <p className="subtitle">Your progress could not be read just now.</p>
  }
  if (!daily.data || (goal.kind === 'workout_days' && !posts.data)) {
    return <LoadingState label="Loading your progress…" />
  }
  const progress = habitGoalProgress({
    goal,
    daily: daily.data,
    workoutPostDays: posts.data ?? [],
    today,
  })
  const week = progress.thisWeek
  const finished = progress.finished.length

  return (
    <div className="grid gap-3">
      {week && (
        <div className="grid gap-1.5">
          <p className="text-[15px]">
            <span className="font-display text-[26px]/none font-medium tabular-nums">
              {week.count}
            </span>{' '}
            of {goal.target} this week so far
            <span className="text-muted-foreground">
              {' '}
              · {week.met ? 'target met' : `${goal.target - week.count} to go`}
            </span>
          </p>
          <ShareBar share={Math.min(1, week.count / goal.target)} />
        </div>
      )}
      <p className="subtitle">
        {finished === 0
          ? 'No whole week has finished yet.'
          : `Reached in ${progress.hit} of ${finished} finished ${finished === 1 ? 'week' : 'weeks'}.`}
        {progress.ended
          ? ' The goal has ended.'
          : ` ${progress.daysLeft} ${progress.daysLeft === 1 ? 'day' : 'days'} left.`}
      </p>
      {finished > 0 && (
        <ul aria-label="Finished weeks" className="m-0 flex list-none flex-wrap gap-1 p-0">
          {progress.finished.slice(-26).map((item) => (
            <li
              key={item.weekStart}
              title={`Week of ${formatShortDay(item.weekStart)}: ${item.count} of ${goal.target}`}
              className={cn(
                'size-3 rounded-full',
                item.met ? 'bg-moss' : 'border border-dashed border-muted-foreground',
              )}
            >
              <span className="sr-only">
                {`Week of ${formatShortDay(item.weekStart)}: ${item.count} of ${goal.target}, ${item.met ? 'reached' : 'not reached'}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function WeightProgress({ goal }: { goal: Goal }) {
  const body = useBodyCheckins(true)
  if (body.isError) return <p className="subtitle">Your weight could not be read just now.</p>
  if (!body.data) return <LoadingState label="Loading your progress…" />
  const progress = weightGoalProgress(body.data, goal)
  return (
    <div className="grid gap-3">
      <p className="text-[15px]">
        {progress.latest === null ? (
          weightGoalWords(progress)
        ) : (
          <>
            <span className="font-display text-[26px]/none font-medium tabular-nums">
              {progress.latest} kg
            </span>{' '}
            now · {weightGoalWords(progress)}
          </>
        )}
      </p>
      {progress.fraction !== null && <ShareBar share={progress.fraction} />}
      {progress.start !== null && progress.fraction !== null && (
        <p className="subtitle text-[13px]">
          {`The share of the way from ${progress.start} kg to ${goal.target} kg.`}
        </p>
      )}
    </div>
  )
}

/**
 * "My goal": one personal goal, with how far along it is. A habit goal (workout days, step days,
 * sleep nights a week) is seen by the circle as a sentence; a weight goal is private to its owner
 * and says so. The progress is worked out here from the person's own check-ins. Set, change and
 * remove all live in this card.
 */
export function GoalCard({ className }: { className?: string }) {
  const today = istDay()
  const goal = useGoal(true)
  const remove = useDeleteGoal()
  const [open, setOpen] = useState(false)

  let body
  if (goal.isPending) {
    body = <LoadingState label="Loading your goal…" />
  } else if (goal.isError) {
    body = (
      <ErrorState
        as="h3"
        title="My goal"
        message={toAppError(goal.error).message}
        onRetry={() => void goal.refetch()}
      />
    )
  } else if (goal.data === null) {
    body = (
      <>
        <p className="subtitle">
          One goal at a time: workouts, steps or sleep each week, or a weight to reach. Weight goals
          are only yours.
        </p>
        <div>
          <Button onClick={() => setOpen(true)}>Set a goal</Button>
        </div>
      </>
    )
  } else {
    const current = goal.data
    body = (
      <>
        <div className="grid gap-0.5">
          <p className="font-display text-[20px]/tight font-medium">{goalSentence(current)}</p>
          <p className="subtitle">{goalPeriod(current, today)}</p>
        </div>
        {isHabitGoalKind(current.kind) ? (
          <HabitProgress goal={current} today={today} />
        ) : (
          <WeightProgress goal={current} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            Change
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate(undefined, {
                onSuccess: () => toast('Goal removed.'),
                onError: (error) => toast.error(toAppError(error).message),
              })
            }}
          >
            Remove
          </Button>
        </div>
      </>
    )
  }

  return (
    <section
      aria-labelledby="goal-heading"
      className={cn('grid content-start gap-4 surface p-5 sm:p-6', className)}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="goal-heading" className="mb-0 flex items-center gap-2">
          <Target className="size-5" aria-hidden="true" />
          My goal
        </h2>
        {goal.data?.kind === 'weight_kg' && (
          <Badge variant="neutral" className="gap-1.5">
            <Lock className="size-3" aria-hidden="true" />
            Private
          </Badge>
        )}
      </div>
      {body}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          title={goal.data ? 'Change your goal' : 'Set a goal'}
          description="One goal at a time."
        >
          {open && (
            <GoalForm existing={goal.data ?? null} today={today} onDone={() => setOpen(false)} />
          )}
        </SheetContent>
      </Sheet>
    </section>
  )
}
