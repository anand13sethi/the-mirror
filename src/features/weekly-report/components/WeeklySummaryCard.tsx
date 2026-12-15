import { CalendarDays } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { toAppError } from '@/lib/errors'
import { useBodyChanges, useLatestReportView } from '../hooks/use-weekly-report'
import { formatChange, formatStreak, weekLabel } from '../format'
import { rankMembers } from '../ranking'
import type { BodyChange, ReportMember } from '../types'
import { ReportStateCard } from './ReportStateCard'

const TARGETS = { sleep: 7, workout: 3, steps: 3 } as const

/**
 * The week summary on Home: each member of the latest published week, with the streak, the three
 * day counts against their targets, the score, and the body change. Body changes are read live;
 * a missing reading shows "not logged" and is never a miss.
 */
export function WeeklySummaryCard({ className }: { className?: string }) {
  const view = useLatestReportView()
  const weekStart = view.status === 'ready' ? view.report.weekStart : null
  const body = useBodyChanges(weekStart)
  if (view.status !== 'ready') {
    return (
      <ReportStateCard title="Week summary" icon={CalendarDays} view={view} className={className} />
    )
  }

  const bodyByUser = new Map((body.data ?? []).map((row) => [row.userId, row]))
  const ranked = rankMembers(view.report.members)
  // Until the body changes arrive a row says so; if they fail, rows show none (not "not logged").
  const bodyState = body.isPending ? 'loading' : body.isError ? 'failed' : 'ready'
  return (
    <Card className={className}>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Week summary</CardTitle>
          <p className="subtitle">
            {weekLabel(view.report.weekStart)} (IST). Days run Monday to Sunday. A blank counts as a
            miss.
          </p>
        </div>
      </CardHeader>
      <ul className="grid gap-5">
        {ranked.map((member) => (
          <MemberWeek
            key={member.userId}
            member={member}
            body={bodyByUser.get(member.userId) ?? null}
            bodyState={bodyState}
          />
        ))}
      </ul>
      {body.isError && (
        <p role="alert" className="subtitle mt-4">
          Body changes could not be loaded. {toAppError(body.error).message}
        </p>
      )}
    </Card>
  )
}

type BodyState = 'loading' | 'failed' | 'ready'

function MemberWeek({
  member,
  body,
  bodyState,
}: {
  member: ReportMember
  body: BodyChange | null
  bodyState: BodyState
}) {
  return (
    <li className="grid gap-2 border-t border-border pt-4 first:border-t-0 first:pt-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[14px] tracking-normal">{member.displayName}</h3>
        <span className="text-[13px]">{formatStreak(member.streak)}</span>
      </div>
      <p className="text-[13px]">
        Score <span className="font-semibold">{member.score}%</span>
      </p>
      <ul className="flex flex-wrap gap-2">
        <DayCount label="Sleep" count={member.sleepDays} target={TARGETS.sleep} />
        <DayCount label="Workout" count={member.workoutDays} target={TARGETS.workout} />
        <DayCount label="Steps" count={member.stepsDays} target={TARGETS.steps} />
      </ul>
      {bodyState === 'loading' && <p className="subtitle">Loading body changes…</p>}
      {bodyState === 'ready' && <BodyTable body={body} />}
    </li>
  )
}

/** The real count, never capped; the target is shown next to it. */
function DayCount({ label, count, target }: { label: string; count: number; target: number }) {
  const met = count >= target
  return (
    <li>
      <Badge variant={met ? 'success' : 'neutral'}>
        {label} {count} {count === 1 ? 'day' : 'days'} (target {target})
      </Badge>
    </li>
  )
}

function BodyTable({ body }: { body: BodyChange | null }) {
  // A member with no body row yet has nothing logged: every value is "not logged".
  const rows = [
    {
      label: 'Weight',
      weekly: formatChange(body?.weightWeeklyKg ?? null, ' kg'),
      overall: formatChange(body?.weightOverallKg ?? null, ' kg'),
    },
    {
      label: 'Waist',
      weekly: formatChange(body?.waistWeeklyCm ?? null, ' cm'),
      overall: formatChange(body?.waistOverallCm ?? null, ' cm'),
    },
    {
      label: 'Body fat',
      weekly: formatChange(body?.bodyFatWeeklyPct ?? null, '%'),
      overall: formatChange(body?.bodyFatOverallPct ?? null, '%'),
    },
  ]
  return (
    <table className="w-full text-left text-[13px]">
      <caption className="sr-only">Body change for this week and since joining</caption>
      <thead>
        <tr className="subtitle">
          <th scope="col" className="pr-2 font-normal">
            Body
          </th>
          <th scope="col" className="pr-2 font-normal">
            This week
          </th>
          <th scope="col" className="font-normal">
            Since joining
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row" className="py-0.5 pr-2 font-normal">
              {row.label}
            </th>
            <td className="py-0.5 pr-2">{row.weekly}</td>
            <td className="py-0.5">{row.overall}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
