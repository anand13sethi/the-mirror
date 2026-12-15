import { Trophy } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { useLatestReportView } from '../hooks/use-weekly-report'
import { rankMembers } from '../ranking'
import { formatStreak, weekLabel } from '../format'
import { ReportStateCard } from './ReportStateCard'

const TARGET_COUNT = 3

/**
 * The group's leaderboard for the latest published week: names, targets hit (0 to 3), and streak.
 * Ties on targets are broken by the longer streak. No emails.
 */
export function LeaderboardCard({ className }: { className?: string }) {
  const view = useLatestReportView()
  if (view.status !== 'ready') {
    return <ReportStateCard title="Leaderboard" icon={Trophy} view={view} className={className} />
  }

  const ranked = rankMembers(view.report.members)
  return (
    <Card className={className}>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Leaderboard</CardTitle>
          <p className="subtitle">Targets hit, then streak. {weekLabel(view.report.weekStart)}</p>
        </div>
      </CardHeader>
      {ranked.length === 0 ? (
        <EmptyState as="h3" title="No members in this report." />
      ) : (
        <ol className="grid gap-3">
          {ranked.map((row) => (
            <li key={row.userId} className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                <span className="w-5 shrink-0 text-[13px] font-bold tabular-nums">{row.rank}</span>
                <span className="truncate text-[14px] font-semibold">{row.displayName}</span>
              </span>
              <span className="shrink-0 text-right text-[13px]">
                <span className="block">
                  {row.targetsHit} of {TARGET_COUNT} targets
                </span>
                <span className="subtitle block">{formatStreak(row.streak)}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
