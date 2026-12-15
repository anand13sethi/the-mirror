import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { useDailyCheckinHistory } from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { checkinHistory, historyWindow, HISTORY_DAYS } from '../history'

/**
 * The caller's own daily check-ins for the last 365 days, newest first. Only the caller's rows are
 * read; other members' check-ins never reach this card. A blank shows as "not logged".
 */
export function CheckinHistoryCard({ today }: { today: string }) {
  const { from, to } = historyWindow(today)
  const history = useDailyCheckinHistory(true, from, to)

  if (history.isPending) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Your check-ins</CardTitle>
        </CardHeader>
        <LoadingState label="Loading your check-ins…" />
      </Card>
    )
  }

  if (history.isError) {
    return (
      <Card>
        <ErrorState
          as="h2"
          title="Your check-ins"
          message={toAppError(history.error).message}
          onRetry={() => void history.refetch()}
        />
      </Card>
    )
  }

  const rows = checkinHistory(history.data, today)

  return (
    <Card>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Your check-ins</CardTitle>
          <p className="subtitle">Your own days from the last {HISTORY_DAYS} days, newest first.</p>
        </div>
      </CardHeader>

      {rows.length === 0 ? (
        <p className="subtitle">
          No check-ins yet. Your check-ins from the last {HISTORY_DAYS} days will show here.
        </p>
      ) : (
        <div
          role="region"
          aria-label="Your check-ins"
          tabIndex={0}
          className="max-h-96 overflow-y-auto rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">Your daily check-ins, newest first</caption>
            <thead className="sticky top-0 bg-card">
              <tr className="subtitle">
                <th scope="col" className="py-2 pr-3 font-normal">
                  Date
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  Sleep
                </th>
                <th scope="col" className="py-2 pr-3 font-normal">
                  Workout
                </th>
                <th scope="col" className="py-2 font-normal">
                  Steps
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.day}>
                  <th scope="row" className="py-2 pr-3 font-normal whitespace-nowrap">
                    {row.date}
                  </th>
                  <td className="py-2 pr-3">{row.sleep}</td>
                  <td className="py-2 pr-3">{row.workout}</td>
                  <td className="py-2">{row.steps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
