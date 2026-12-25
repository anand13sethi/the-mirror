import { Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Avatar } from '@/components/ui/avatar'
import { useAuth } from '@/features/auth'
import { istWeekStart, useIstToday } from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { weekLabel } from '../format'
import { useLatestReportView, useLiveStandings } from '../hooks/use-weekly-report'
import { rankLiveMembers, rankMembers } from '../ranking'
import type { LatestReport } from '../types'
import { ReportStateCard } from './ReportStateCard'
import { WeeklyReportSheet } from './WeeklyReportSheet'

const TARGET_COUNT = 3

type Board = 'last' | 'live'

const BOARDS: { id: Board; label: string }[] = [
  { id: 'last', label: 'Last week' },
  { id: 'live', label: 'This week so far' },
]

type LeaderboardCardProps = {
  className?: string
  /** A link asked for the weekly report (`/home?report=1`). It opens only when a report exists. */
  reportRequested?: boolean
  /** Called once the request has been looked at, whether or not the report opened. */
  onReportHandled?: () => void
}

/**
 * The leaderboard on Home, in two views of the same ranking: last week's published result, and
 * this week so far, counted live with the same rules. Avatar, name, targets hit; it ranks
 * consistency only. It has no body metrics and no emails, and no surface of its own: Home sets it
 * beside the week's progress on one panel.
 */
export function LeaderboardCard({
  className,
  reportRequested = false,
  onReportHandled,
}: LeaderboardCardProps) {
  const view = useLatestReportView()
  const live = useLiveStandings()
  const { user } = useAuth()
  const weekStart = istWeekStart(useIstToday())
  const [chosen, setChosen] = useState<Board | null>(null)
  const [reportOpen, setReportOpen] = useState(false)

  // A deep link is acted on once the report is known, does nothing when there is none, and is then
  // reported as handled. State is adjusted while rendering, which React allows for a component's own
  // state when guarded like this.
  const [consumed, setConsumed] = useState(false)
  if (reportRequested && view.status !== 'pending' && !consumed) {
    setConsumed(true)
    if (view.status === 'ready') setReportOpen(true)
  } else if (!reportRequested && consumed) {
    setConsumed(false)
  }
  useEffect(() => {
    if (consumed) onReportHandled?.()
  }, [consumed, onReportHandled])

  if (view.status !== 'ready' && view.status !== 'empty') {
    return <ReportStateCard title="Leaderboard" icon={Trophy} view={view} className={className} />
  }

  const report = view.status === 'ready' ? view.report : null
  const board: Board = report ? (chosen ?? 'last') : 'live'

  return (
    <section aria-labelledby="leaderboard-heading" className={className}>
      <h2 id="leaderboard-heading" className="mb-1">
        {board === 'last' ? "Last week's standings · next on Sunday" : 'This week so far'}
      </h2>
      <p className="subtitle">Ranked by consistency, not body metrics.</p>
      <p className="subtitle mb-3 text-[13px]">
        {board === 'last' && report
          ? `Week of ${weekLabel(report.weekStart)} (IST)`
          : `Week of ${weekLabel(weekStart)} (IST). Not final until Sunday at 11:55 PM.`}
      </p>
      {!report && (
        <p className="subtitle mb-3 text-[13px]">
          No weekly report yet. The first one is published on Sunday at 11:55 PM IST.
        </p>
      )}
      {report && (
        <div
          role="group"
          aria-label="Which standings"
          className="mb-3 inline-flex rounded-pill bg-soft p-1"
        >
          {BOARDS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={board === id}
              onClick={() => setChosen(id)}
              className={cn(
                'min-h-11 rounded-pill px-4 text-[13px] font-medium transition-colors',
                board === id ? 'bg-background shadow-sm' : 'text-muted-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {board === 'last' && report ? (
        <LastWeek report={report} userId={user?.id} />
      ) : (
        <ThisWeek live={live} userId={user?.id} />
      )}
      {report && board === 'last' && (
        <WeeklyReportSheet report={report} open={reportOpen} onOpenChange={setReportOpen} />
      )}
    </section>
  )
}

function LastWeek({ report, userId }: { report: LatestReport; userId: string | undefined }) {
  const ranked = rankMembers(report.members)
  if (ranked.length === 0) return <EmptyState as="h3" title="No members in this report." />
  return (
    <ol className="grid divide-y divide-border">
      {ranked.map((row) => (
        <Row
          key={row.userId}
          rank={row.rank}
          displayName={row.displayName}
          isYou={row.userId === userId}
          note={row.streak > 0 ? `${row.streak}-week streak` : undefined}
          targetsHit={row.targetsHit}
        />
      ))}
    </ol>
  )
}

function ThisWeek({
  live,
  userId,
}: {
  live: ReturnType<typeof useLiveStandings>
  userId: string | undefined
}) {
  if (live.data === undefined) {
    if (!live.isError) return <LoadingState label="Loading this week so far" />
    return (
      <ErrorState
        as="h3"
        title="This week so far"
        message={toAppError(live.error).message}
        onRetry={() => void live.refetch()}
      />
    )
  }
  const ranked = rankLiveMembers(live.data)
  if (ranked.length === 0) return <EmptyState as="h3" title="No members yet." />
  return (
    <ol className="grid divide-y divide-border">
      {ranked.map((row) => (
        <Row
          key={row.userId}
          rank={row.rank}
          displayName={row.displayName}
          isYou={row.userId === userId}
          note={`Sleep ${row.sleepDays}/7 · Workout ${row.workoutDays}/3 · Steps ${row.stepsDays}/3`}
          targetsHit={row.targetsHit}
        />
      ))}
    </ol>
  )
}

type RowProps = {
  rank: number
  displayName: string
  isYou: boolean
  /** One quiet line under the name. */
  note?: string
  targetsHit: number
}

function Row({ rank, displayName, isYou, note, targetsHit }: RowProps) {
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0">
      <span
        aria-hidden="true"
        className="w-4 shrink-0 text-center font-display text-[19px]/none text-muted-foreground tabular-nums"
      >
        {rank}
      </span>
      <Avatar name={displayName} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium">
          <span className="sr-only">{`Rank ${rank}: `}</span>
          {displayName}
          {isYou && <span className="font-normal text-muted-foreground"> · you</span>}
        </span>
        {note && <span className="block text-[12px] text-muted-foreground">{note}</span>}
      </span>
      <span className="shrink-0 text-[14px] tabular-nums">
        <span aria-hidden="true">
          <span className="font-medium">{targetsHit}</span>
          <span className="text-muted-foreground">/{TARGET_COUNT}</span>
        </span>
        <span className="sr-only">{`${targetsHit} of ${TARGET_COUNT} targets hit`}</span>
      </span>
    </li>
  )
}
