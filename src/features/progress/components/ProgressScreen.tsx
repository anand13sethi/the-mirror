import { TrendingUp } from 'lucide-react'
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
  useDailyCheckins,
  useWorkoutPostDays,
} from '@/features/checkins'
import { PastWeeksCard } from '@/features/weekly-report'
import { toAppError } from '@/lib/errors'
import { useBaselineEntry } from '../baseline-entry'
import { BaselinePrompt } from './BaselinePrompt'
import { BodyCard } from './BodyCard'
import { CheckinHistoryCard } from './CheckinHistoryCard'
import { TodayCheckinCard } from './TodayCheckinCard'
import { WeekTargetsCard } from './WeekTargetsCard'
import { countWeek, joinBaseline } from '../summary'

/**
 * The My Progress content: today's check-in, this week's targets, and the body section. Members
 * only; the database enforces it, and this screen only avoids asking for data it cannot have.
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
  // Called before any early return, so the entry state is kept while the screen re-renders.
  const baselineEntry = useBaselineEntry(
    user?.id ?? null,
    body.data !== undefined && joinBaseline(body.data) !== undefined,
  )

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

  const counts = countWeek({
    daily: daily.data,
    workoutPostDays: workoutPosts.data,
    weekDays: istWeekDays(weekStart),
  })
  const savedToday = daily.data.find((row) => row.day === today)

  return (
    <div className="grid gap-[15px] md:grid-cols-2 md:gap-[19px]">
      <TodayCheckinCard
        day={today}
        saved={savedToday}
        prefillWorkout={workoutPosts.data.includes(today)}
      />
      <WeekTargetsCard counts={counts} />
      <BaselinePrompt entry={baselineEntry} />
      <BodyCard rows={body.data} weekStart={weekStart} baselineEntry={baselineEntry} />
      <CheckinHistoryCard today={today} />
      <PastWeeksCard />
    </div>
  )
}

function PageLoading() {
  return (
    <Card>
      <LoadingState label="Loading your progress…" />
    </Card>
  )
}
