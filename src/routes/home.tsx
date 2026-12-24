import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'
import { CheckinCard } from '@/features/checkins'
import { Feed } from '@/features/feed'
import { MembershipNotice } from '@/features/membership'
import { PushPrompt } from '@/features/notifications'
import { HomeWeekProgress } from '@/features/progress'
import { LeaderboardCard } from '@/features/weekly-report'

function greeting(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning.'
  if (hour >= 12 && hour < 18) return 'Good afternoon.'
  return 'Good evening.'
}

// "Tuesday, 15 December".
function today(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).formatToParts(date)
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('weekday')}, ${part('day')} ${part('month')}`
}

/**
 * Home, top to bottom: a greeting beside tonight's check-in, the week's progress beside the
 * leaderboard on one quiet surface, a line about the circle when something needs attention, and
 * then the feed, which carries the most visual weight.
 */
export function Component() {
  const now = new Date()
  return (
    <>
      <PushPrompt />

      <div className="grid items-stretch gap-6 sm:grid-cols-2 sm:gap-8">
        <PageHeader
          className="mb-0 self-center"
          eyebrow={today(now)}
          title={greeting(now.getHours())}
          subtitle="A little progress beats another elaborate excuse."
        />
        <CheckinCard />
      </div>

      <Card className="mt-10 grid gap-8 md:grid-cols-2 md:gap-0 md:p-0">
        <HomeWeekProgress className="md:p-8 md:pr-10" />
        <LeaderboardCard className="border-t border-border pt-8 md:border-t-0 md:border-l md:p-8 md:pl-10" />
      </Card>

      <MembershipNotice />

      <Feed className="mt-12" />
    </>
  )
}
