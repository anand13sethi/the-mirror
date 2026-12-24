import { CircleGoals } from './CircleGoals'
import { GoalCard } from './GoalCard'

/** Your goal with its progress, and the habit goals others have set. Used on Profile. */
export function GoalSection() {
  return (
    <div className="grid gap-6 md:grid-cols-2 md:items-start">
      <GoalCard />
      <CircleGoals />
    </div>
  )
}
