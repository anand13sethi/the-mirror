import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { istDay } from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { goalPeriod, goalSentence } from '../goals'
import { useCircleGoals } from '../hooks/use-progress'

/**
 * The habit goals other members have set, as sentences with their end dates. A body goal is never
 * in this list (the database does not return it), and no member's numbers are shown.
 */
export function CircleGoals() {
  const today = istDay()
  const goals = useCircleGoals(true, today)

  let body
  if (goals.isPending) body = <LoadingState label="Loading goals…" />
  else if (goals.isError) {
    body = (
      <ErrorState
        as="h3"
        title="Goals"
        message={toAppError(goals.error).message}
        onRetry={() => void goals.refetch()}
      />
    )
  } else if (goals.data.length === 0) {
    body = <p className="subtitle">No one else has set a goal yet.</p>
  } else {
    body = (
      <ul className="m-0 grid list-none divide-y divide-border p-0">
        {goals.data.map((goal) => (
          <li key={goal.userId} className="grid gap-0.5 py-3 first:pt-0 last:pb-0">
            <p className="text-[15px] font-medium">{goal.displayName}</p>
            <p className="subtitle">
              {goalSentence(goal)}. {goalPeriod(goal, today)}.
            </p>
          </li>
        ))}
      </ul>
    )
  }

  return (
    <section
      aria-labelledby="circle-goals-heading"
      className="grid content-start gap-4 surface p-5 sm:p-6"
    >
      <h2 id="circle-goals-heading" className="mb-0">
        Goals in the circle
      </h2>
      {body}
    </section>
  )
}
