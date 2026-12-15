import { ChevronDown } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Badge } from '@/components/ui/badge'
import { useDailyCheckinHistory } from '@/features/checkins'
import { useOwnPastWeeks } from '@/features/weekly-report'
import { toAppError } from '@/lib/errors'
import {
  checkinHistory,
  historyWeeks,
  historyWindow,
  HISTORY_DAYS,
  type HistoryWeek,
} from '../history'

const STATUS_BADGE = {
  complete: 'success',
  'in-progress': 'neutral',
  incomplete: 'neutral',
} as const

/** "2 of 3 targets" with the streak, from the week's published report. Own numbers only. */
function reportLine(report: NonNullable<HistoryWeek['report']>): string {
  const streak =
    report.streak === 0
      ? 'no streak yet'
      : `${report.streak} ${report.streak === 1 ? 'week' : 'weeks'} in a row`
  return `${report.targetsHit} of 3 targets in the report, ${streak}`
}

function WeekRow({ week }: { week: HistoryWeek }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-4 first:pt-0 md:grid-cols-[11rem_minmax(0,1fr)_auto] md:items-start md:gap-x-6">
      <h3 className="mb-0 font-display text-[19px]/tight font-medium">{week.range}</h3>
      <Badge variant={STATUS_BADGE[week.status]} className="md:order-last">
        {week.statusLabel}
      </Badge>
      <div className="col-span-2 grid gap-1 md:col-span-1">
        <p className="text-[14px]">{week.detail}</p>
        {week.report && <p className="subtitle text-[13px]">{reportLine(week.report)}</p>}
      </div>
    </li>
  )
}

/** Every saved day in the last 365 days, as a table. Kept so no day is out of reach. */
function EveryDay({ rows }: { rows: ReturnType<typeof checkinHistory> }) {
  return (
    <details className="group border-t border-border pt-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-[14px] font-medium [&::-webkit-details-marker]:hidden">
        See every day
        <ChevronDown
          className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <p className="subtitle mb-2">
        Your own days from the last {HISTORY_DAYS} days, newest first.
      </p>
      {rows.length === 0 ? (
        <p className="subtitle">
          No check-ins yet. Your check-ins from the last {HISTORY_DAYS} days will show here.
        </p>
      ) : (
        <div
          role="region"
          aria-label="Your check-ins"
          tabIndex={0}
          className="max-h-96 overflow-auto rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">Your daily check-ins, newest first</caption>
            <thead className="sticky top-0 bg-background">
              <tr className="text-muted-foreground">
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
    </details>
  )
}

/**
 * "Check-in history": the last eight weeks as plain rows with missing data written out, and a
 * quiet "See every day" disclosure with all 365 days. Only the caller's own rows are read. The
 * published targets and streak sit beside each week; if the reports cannot be read the list
 * simply goes without them.
 */
export function CheckinHistory({ today }: { today: string }) {
  const { from, to } = historyWindow(today)
  const history = useDailyCheckinHistory(true, from, to)
  const published = useOwnPastWeeks()

  let body
  if (history.isPending) {
    body = <LoadingState label="Loading your check-ins…" />
  } else if (history.isError) {
    body = (
      <ErrorState
        as="h3"
        title="Your check-ins"
        message={toAppError(history.error).message}
        onRetry={() => void history.refetch()}
      />
    )
  } else {
    const weeks = historyWeeks({ rows: history.data, today, reports: published.weeks })
    body = (
      <>
        <ol className="grid divide-y divide-border">
          {weeks.map((week) => (
            <WeekRow key={week.weekStart} week={week} />
          ))}
        </ol>
        <EveryDay rows={checkinHistory(history.data, today)} />
      </>
    )
  }

  return (
    <section aria-labelledby="progress-history-heading" className="grid gap-4">
      <div>
        <h2 id="progress-history-heading">Check-in history</h2>
        <p className="subtitle">Recent weeks, newest first. Gaps are named, not hidden.</p>
      </div>
      {body}
    </section>
  )
}
