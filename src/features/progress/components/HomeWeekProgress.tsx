import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import {
  istWeekDays,
  istWeekStart,
  useDailyCheckins,
  useIstToday,
  useWorkoutPostDays,
} from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { countWeek } from '../summary'
import { WeekProgressRows } from './WeekProgressRows'

/**
 * This week's targets on Home: the caller's own Sleep, Workout and Steps as quiet rows. Members
 * only: for anyone else it renders nothing. Reads the same data as the Progress page, so the two
 * always agree.
 */
export function HomeWeekProgress({ className }: { className?: string }) {
  const { isConfigured, user } = useAuth()
  const access = useAccess()
  const isMember = access.data?.isMember === true
  const enabled = isConfigured && user !== null && isMember

  const weekStart = istWeekStart(useIstToday())
  const daily = useDailyCheckins(enabled, weekStart)
  const workoutPosts = useWorkoutPostDays(enabled, weekStart)

  if (!enabled) return null

  const queries = [daily, workoutPosts]
  const failed = queries.find((query) => query.isError)
  if (failed) {
    return (
      <ErrorState
        className={className}
        as="h2"
        title="This week"
        message={toAppError(failed.error).message}
        onRetry={() =>
          void Promise.all(queries.filter((query) => query.isError).map((query) => query.refetch()))
        }
      />
    )
  }

  if (!daily.data || !workoutPosts.data) {
    return <LoadingState label="Loading this week…" className={className} />
  }

  const counts = countWeek({
    daily: daily.data,
    workoutPostDays: workoutPosts.data,
    weekDays: istWeekDays(weekStart),
  })
  return (
    <section aria-labelledby="home-week-heading" className={className}>
      <h2 id="home-week-heading">This week</h2>
      {counts.loggedDays === 0 && (
        <p className="subtitle mb-4">Nothing logged yet this week. Monday has no memory.</p>
      )}
      <WeekProgressRows counts={counts} />
    </section>
  )
}
