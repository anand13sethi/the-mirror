import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Card } from '@/components/ui/card'
import { useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import {
  istDay,
  istWeekDays,
  istWeekStart,
  useDailyCheckins,
  useWorkoutPostDays,
} from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { countWeek } from '../summary'
import { WeekTargetsCard } from './WeekTargetsCard'

/**
 * The caller's own targets for this IST week, shown on Home. Members only: for anyone else the card
 * renders nothing, as the Progress screen does. Reads the same data as Progress, so the two agree.
 */
export function ThisWeekCard() {
  const { isConfigured, user } = useAuth()
  const access = useAccess()
  const isMember = access.data?.isMember === true
  const enabled = isConfigured && user !== null && isMember

  const weekStart = istWeekStart(istDay())
  const daily = useDailyCheckins(enabled, weekStart)
  const workoutPosts = useWorkoutPostDays(enabled, weekStart)

  if (!enabled) return null

  const queries = [daily, workoutPosts]
  const failed = queries.find((query) => query.isError)
  if (failed) {
    return (
      <Card>
        <ErrorState
          as="h2"
          title="This week"
          message={toAppError(failed.error).message}
          onRetry={() =>
            void Promise.all(
              queries.filter((query) => query.isError).map((query) => query.refetch()),
            )
          }
        />
      </Card>
    )
  }

  if (!daily.data || !workoutPosts.data) {
    return (
      <Card>
        <LoadingState label="Loading this week…" />
      </Card>
    )
  }

  const counts = countWeek({
    daily: daily.data,
    workoutPostDays: workoutPosts.data,
    weekDays: istWeekDays(weekStart),
  })
  return <WeekTargetsCard counts={counts} />
}
