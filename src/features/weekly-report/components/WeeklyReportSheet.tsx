import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { formatStreak, weekLabel } from '../format'
import { rankMembers } from '../ranking'
import type { LatestReport, ReportMember } from '../types'

const TARGETS = { sleep: 7, workout: 3, steps: 3 } as const

/**
 * The week in full, behind a quiet button under the leaderboard: each member's streak, score and
 * the three day counts against their targets. Body metrics are private to each person and are not
 * part of it. A blank counts as a miss.
 */
export function WeeklyReportSheet({
  report,
  open,
  onOpenChange,
}: {
  report: LatestReport
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const ranked = rankMembers(report.members)

  return (
    <>
      <Button variant="ghost" size="sm" className="mt-3 -ml-4" onClick={() => onOpenChange(true)}>
        The week in full
      </Button>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          width="lg"
          title="The week in full"
          description={`${weekLabel(report.weekStart)} (IST). Days run Monday to Sunday. A blank counts as a miss.`}
        >
          <ul className="grid divide-y divide-border">
            {ranked.map((member) => (
              <MemberWeek key={member.userId} member={member} />
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  )
}

function MemberWeek({ member }: { member: ReportMember }) {
  return (
    <li className="grid gap-2 py-4 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="mb-0 text-[15px]">{member.displayName}</h3>
        <span className="text-[13px] text-muted-foreground">{formatStreak(member.streak)}</span>
      </div>
      <p className="text-[13px]">
        Score <span className="font-semibold">{member.score}%</span>
      </p>
      <ul className="flex flex-wrap gap-2">
        <DayCount label="Sleep" count={member.sleepDays} target={TARGETS.sleep} />
        <DayCount label="Workout" count={member.workoutDays} target={TARGETS.workout} />
        <DayCount label="Steps" count={member.stepsDays} target={TARGETS.steps} />
      </ul>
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
