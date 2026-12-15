import { CalendarDays } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { formatStreak } from '../format'
import { useReportHistory } from '../hooks/use-weekly-report'
import { ownPastWeeks } from './past-weeks'

const TARGETS_TOTAL = 3
const NO_REPORTS = 'No reports yet. The first one lands on Sunday at 11 PM IST.'

/**
 * The published weeks, newest first, with only the signed-in member's own targets hit and streak.
 * Other members' numbers are read by the database but never shown here. Weeks with no line for the
 * member are skipped.
 */
export function PastWeeksCard({ className }: { className?: string }) {
  const { user } = useAuth()
  const history = useReportHistory(true)

  if (history.isPending) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle>Past weeks</CardTitle>
        </CardHeader>
        <LoadingState label="Loading past weeks…" />
      </Card>
    )
  }

  if (history.isError) {
    return (
      <Card className={className}>
        <ErrorState
          as="h2"
          title="Past weeks"
          message={toAppError(history.error).message}
          onRetry={() => void history.refetch()}
        />
      </Card>
    )
  }

  const weeks = user === null ? [] : ownPastWeeks(history.data, user.id)

  return (
    <Card className={className}>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Past weeks</CardTitle>
          <p className="subtitle">Your own numbers for each published week, newest first (IST).</p>
        </div>
      </CardHeader>

      {weeks.length === 0 ? (
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground"
          >
            <CalendarDays className="size-4" />
          </span>
          <p className="subtitle">{NO_REPORTS}</p>
        </div>
      ) : (
        <div
          role="region"
          aria-label="Past weeks"
          tabIndex={0}
          className="max-h-80 overflow-y-auto rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">
              Your targets hit and your streak for each published week
            </caption>
            <thead>
              <tr className="subtitle">
                <th scope="col" className="py-2 pr-3 font-normal">
                  Week
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  Targets hit
                </th>
                <th scope="col" className="py-2 font-normal">
                  Streak
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {weeks.map((week) => (
                <tr key={week.weekStart}>
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {week.range}
                  </th>
                  <td className="py-2 pr-3 font-semibold">
                    {week.targetsHit} of {TARGETS_TOTAL}
                  </td>
                  <td className="py-2">{formatStreak(week.streak)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
