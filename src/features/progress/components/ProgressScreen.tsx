import { TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Card } from '@/components/ui/card'
import { useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import {
  istDay,
  istWeekDays,
  istWeekStart,
  useBodyCheckins,
  useDailyCheckinHistory,
  useDailyCheckins,
  useWorkoutPostDays,
  useWorkoutPostDaysInRange,
} from '@/features/checkins'
import { useOwnPastWeeks } from '@/features/weekly-report'
import { toAppError } from '@/lib/errors'
import { useBaselineEntry } from '../baseline-entry'
import { historyWeeks, historyWindow } from '../history'
import { daysIn, earliestDay, rangeWindow, type RangeKey } from '../ranges'
import { useStoredRange } from '../use-stored-range'
import { countWeek, joinBaseline, weekDayStates } from '../summary'
import { BodyCheckinPanel } from './BodyCheckinPanel'
import { BodyTrends } from './BodyTrends'
import { CheckinHistory } from './CheckinHistory'
import { GoalCard } from './GoalCard'
import { HabitCharts } from './HabitCharts'
import { MyRatings } from './MyRatings'
import { STRIP_MAX_WEEKS } from './PastWeeksStrip'
import { ProgressPhotos } from './ProgressPhotos'
import { RangeBar } from './RangeBar'
import { WeekSection } from './WeekSection'
import { WeighInSheet } from './WeighInSheet'

/**
 * The Progress content: this week against the targets, the private body check-in and trends, and
 * the check-in history. Today's check-in lives on Home. Members only; the database enforces it,
 * and this screen only avoids asking for data it cannot have.
 */
export function ProgressScreen() {
  const { isConfigured, user } = useAuth()
  const access = useAccess()

  if (!isConfigured) {
    return (
      <Card>
        <EmptyState
          as="h2"
          icon={TrendingUp}
          title="Not connected yet"
          description="Check-ins will show here once the backend is connected."
        />
      </Card>
    )
  }

  // Decide on the access answer first, as the other screens do: a failed refresh keeps the last one.
  const role = access.data
  if (!role) {
    if (access.isError) {
      return (
        <Card>
          <ErrorState
            as="h2"
            title="Progress"
            message={toAppError(access.error).message}
            onRetry={() => void access.refetch()}
          />
        </Card>
      )
    }
    return <PageLoading />
  }

  if (!role.isMember) {
    return (
      <Card>
        <EmptyState
          as="h2"
          icon={TrendingUp}
          title="Check-ins are for members"
          description="Only members of the group check in."
        />
      </Card>
    )
  }

  if (user === null) return <PageLoading />
  return <ProgressContent />
}

function ProgressContent() {
  const { user } = useAuth()
  const today = istDay()
  const weekStart = istWeekStart(today)
  const daily = useDailyCheckins(true, weekStart)
  const workoutPosts = useWorkoutPostDays(true, weekStart)
  const body = useBodyCheckins(true)
  // The year of days behind the charts, read once and cut to the range on the device.
  const { from, to } = historyWindow(today)
  const history = useDailyCheckinHistory(true, from, to)
  const postDays = useWorkoutPostDaysInRange(true, from, to)
  const published = useOwnPastWeeks()
  const [range, setRange] = useStoredRange(user?.id ?? null)
  // Called before any early return, so the entry state is kept while the screen re-renders.
  const baselineEntry = useBaselineEntry(
    user?.id ?? null,
    body.data !== undefined && joinBaseline(body.data) !== undefined,
  )

  // The weigh-in sheet: opened by a button here, or by the link `/progress?weighin=1`, which is
  // taken off the address once it has done its work.
  const [params, setParams] = useSearchParams()
  const [weighInOpen, setWeighInOpen] = useState(() => params.get('weighin') === '1')
  const wantsWeighIn = params.get('weighin') === '1'
  if (wantsWeighIn && !weighInOpen) setWeighInOpen(true)
  useEffect(() => {
    if (!wantsWeighIn) return
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('weighin')
        return next
      },
      { replace: true },
    )
  }, [wantsWeighIn, setParams])

  const queries = [daily, workoutPosts, body]
  const failed = queries.find((query) => query.isError)
  if (failed) {
    return (
      <Card>
        <ErrorState
          as="h2"
          title="Progress"
          message={toAppError(failed.error).message}
          onRetry={() => void Promise.all(queries.filter((q) => q.isError).map((q) => q.refetch()))}
        />
      </Card>
    )
  }
  if (!daily.data || !workoutPosts.data || !body.data) return <PageLoading />

  const weekDays = istWeekDays(weekStart)
  const counts = countWeek({
    daily: daily.data,
    workoutPostDays: workoutPosts.data,
    weekDays,
  })
  const days = weekDayStates({
    daily: daily.data,
    workoutPostDays: workoutPosts.data,
    weekDays,
    today,
  })

  const bodyWindow = rangeWindow(
    range,
    today,
    earliestDay(
      body.data
        .filter((row) => row.weightKg !== null || row.waistCm !== null || row.bodyFatPct !== null)
        .map((row) => row.weekStart),
    ),
  )

  return (
    <div className="grid gap-12 sm:gap-14">
      <div className="grid gap-12 sm:grid-cols-2 sm:items-start sm:gap-8 md:gap-14">
        <WeekSection counts={counts} days={days} />
        <BodyCheckinPanel
          rows={body.data}
          weekStart={weekStart}
          baselineEntry={baselineEntry}
          onOpenWeighIn={() => setWeighInOpen(true)}
        />
      </div>

      <GoalCard />

      <div className="grid gap-8">
        <RangeBar value={range} onChange={setRange} />
        <BodyTrends rows={body.data} window={bodyWindow} range={range} />
        <HabitsBlock
          history={history}
          postDays={postDays}
          published={published.weeks}
          range={range}
          today={today}
        />
        <MyRatings range={range} today={today} />
      </div>

      <ProgressPhotos />
      <CheckinHistory today={today} />
      <WeighInSheet open={weighInOpen} onOpenChange={setWeighInOpen} />
    </div>
  )
}

/** The habit charts, with their own loading and error states: the year of days is read apart. */
function HabitsBlock({
  history,
  postDays,
  published,
  range,
  today,
}: {
  history: ReturnType<typeof useDailyCheckinHistory>
  postDays: ReturnType<typeof useWorkoutPostDaysInRange>
  published: ReturnType<typeof useOwnPastWeeks>['weeks']
  range: RangeKey
  today: string
}) {
  const failed = history.isError ? history : postDays.isError ? postDays : null
  if (failed) {
    return (
      <ErrorState
        as="h2"
        title="Daily habits"
        message={toAppError(failed.error).message}
        onRetry={() => void failed.refetch()}
      />
    )
  }
  if (!history.data || !postDays.data) return <LoadingState label="Loading your check-ins…" />

  const window = rangeWindow(
    range,
    today,
    earliestDay([...history.data.map((row) => row.day), ...postDays.data]),
  )
  const weeks = historyWeeks({
    rows: history.data,
    today,
    reports: published,
    limit: Math.min(STRIP_MAX_WEEKS, Math.ceil(daysIn(window) / 7) + 1),
  })
  return (
    <HabitCharts
      rows={history.data}
      postDays={postDays.data}
      window={window}
      today={today}
      range={range}
      weeks={weeks}
    />
  )
}

function PageLoading() {
  return (
    <Card>
      <LoadingState label="Loading your progress…" />
    </Card>
  )
}
