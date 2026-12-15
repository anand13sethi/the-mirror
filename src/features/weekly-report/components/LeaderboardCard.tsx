import { Trophy } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { Avatar } from '@/components/ui/avatar'
import { useAuth } from '@/features/auth'
import { weekLabel } from '../format'
import { useLatestReportView } from '../hooks/use-weekly-report'
import { rankMembers } from '../ranking'
import { ReportStateCard } from './ReportStateCard'
import { WeeklyReportSheet } from './WeeklyReportSheet'

const TARGET_COUNT = 3

/**
 * The condensed leaderboard for the latest published week: avatar, name, targets hit. It ranks
 * consistency only (targets, then streak). It has no body metrics and no emails, and no surface of
 * its own: Home sets it beside the week's progress on one panel.
 */
export function LeaderboardCard({ className }: { className?: string }) {
  const view = useLatestReportView()
  const { user } = useAuth()
  if (view.status !== 'ready') {
    return <ReportStateCard title="Leaderboard" icon={Trophy} view={view} className={className} />
  }

  const ranked = rankMembers(view.report.members)
  return (
    <section aria-labelledby="leaderboard-heading" className={className}>
      <h2 id="leaderboard-heading" className="mb-1">
        Leaderboard
      </h2>
      <p className="subtitle">Ranked by consistency, not body metrics.</p>
      <p className="subtitle mb-4 text-[13px]">Week of {weekLabel(view.report.weekStart)} (IST)</p>
      {ranked.length === 0 ? (
        <EmptyState as="h3" title="No members in this report." />
      ) : (
        <ol className="grid divide-y divide-border">
          {ranked.map((row) => (
            <li key={row.userId} className="flex items-center gap-3 py-2.5 first:pt-0">
              <span
                aria-hidden="true"
                className="w-4 shrink-0 text-center font-display text-[19px]/none text-muted-foreground tabular-nums"
              >
                {row.rank}
              </span>
              <Avatar name={row.displayName} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">
                  <span className="sr-only">{`Rank ${row.rank}: `}</span>
                  {row.displayName}
                  {row.userId === user?.id && (
                    <span className="font-normal text-muted-foreground"> · you</span>
                  )}
                </span>
                {row.streak > 0 && (
                  <span className="block text-[12px] text-muted-foreground">
                    {row.streak}-week streak
                  </span>
                )}
              </span>
              <span className="shrink-0 text-[14px] tabular-nums">
                <span aria-hidden="true">
                  <span className="font-medium">{row.targetsHit}</span>
                  <span className="text-muted-foreground">/{TARGET_COUNT}</span>
                </span>
                <span className="sr-only">{`${row.targetsHit} of ${TARGET_COUNT} targets hit`}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      <WeeklyReportSheet report={view.report} />
    </section>
  )
}
