import { useCallback } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'
import { CheckedInToday, CheckinCard, useIstToday } from '@/features/checkins'
import { Feed } from '@/features/feed'
import { MembershipNotice } from '@/features/membership'
import { PushPrompt } from '@/features/notifications'
import { HomeWeekProgress, WeighInDue } from '@/features/progress'
import { LeaderboardCard, useRefreshLiveStandings } from '@/features/weekly-report'

function greeting(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning.'
  if (hour >= 12 && hour < 18) return 'Good afternoon.'
  return 'Good evening.'
}

// "Tuesday, 15 December", for an IST day as `YYYY-MM-DD`.
function dayLabel(day: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).formatToParts(new Date(`${day}T00:00:00Z`))
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('weekday')}, ${part('day')} ${part('month')}`
}

/**
 * Home, top to bottom: a greeting beside today's check-in, who has checked in, the week's progress
 * beside the leaderboard on one quiet surface, a line about the circle when something needs
 * attention, and then the feed, which carries the most visual weight.
 *
 * Notifications link here: `/home?checkin=1` opens the check-in and `/home?report=1` opens the
 * weekly report. Each is removed from the address once looked at, so a refresh does not repeat it.
 */
export function Component() {
  const day = useIstToday()
  const [params, setParams] = useSearchParams()
  const refreshStandings = useRefreshLiveStandings()

  const removeParam = useCallback(
    (name: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          next.delete(name)
          return next
        },
        { replace: true },
      ),
    [setParams],
  )
  const checkinHandled = useCallback(() => removeParam('checkin'), [removeParam])
  const reportHandled = useCallback(() => removeParam('report'), [removeParam])

  return (
    <>
      <PushPrompt />

      <div className="grid items-stretch gap-6 sm:grid-cols-2 sm:gap-8">
        <PageHeader
          className="mb-0 self-center"
          eyebrow={dayLabel(day)}
          title={greeting(new Date().getHours())}
          subtitle="A little progress beats another elaborate excuse."
        />
        <CheckinCard
          openRequested={params.get('checkin') === '1'}
          onOpenHandled={checkinHandled}
          onSaved={refreshStandings}
        />
      </div>

      <CheckedInToday className="mt-6" />

      <Card className="mt-10 grid gap-8 md:grid-cols-2 md:gap-0 md:p-0">
        <HomeWeekProgress className="md:p-8 md:pr-10" />
        <LeaderboardCard
          className="border-t border-border pt-8 md:border-t-0 md:border-l md:p-8 md:pl-10"
          reportRequested={params.get('report') === '1'}
          onReportHandled={reportHandled}
        />
      </Card>

      <WeighInDue className="mt-6" />

      <MembershipNotice />

      <Feed className="mt-12" />
    </>
  )
}
