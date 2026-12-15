import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth'
import { Feed } from '@/features/feed'
import { MembershipCard } from '@/features/membership'
import { useProfile } from '@/features/profile'
import { ThisWeekCard } from '@/features/progress'
import { LeaderboardCard, WeeklySummaryCard } from '@/features/weekly-report'

function greeting(hour: number) {
  if (hour >= 5 && hour < 12) return 'Good morning'
  if (hour >= 12 && hour < 18) return 'Good afternoon'
  return 'Good evening'
}

// "Tuesday, 15 December", the wireframe's format.
function today(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).formatToParts(date)
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${part('weekday')}, ${part('day')} ${part('month')}`
}

export function Component() {
  const { user } = useAuth()
  // The name a member saved on Profile wins over the one from sign-up (which is kept in the sign-in
  // metadata and is not updated when the profile changes).
  const profile = useProfile()
  const now = new Date()
  const name = profile.data?.displayName ?? user?.displayName
  const firstName = name?.split(/\s+/)[0]
  return (
    <>
      <PageHeader
        className="flex-col items-start sm:flex-row"
        eyebrow={`${today(now)} · Your group`}
        title={`${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}.`}
        subtitle="See this week's group activity and membership updates."
        actions={
          <Button asChild className="mt-2 rounded-full px-4 sm:mt-0">
            <Link to="/update">
              <Plus aria-hidden="true" className="size-4" />
              Update
            </Link>
          </Button>
        }
      />
      {/* Top row: the leaderboard next to the week summary, stacked on phones. The membership
          card sits under the leaderboard. Both report cards show the latest published week. */}
      <div className="grid gap-[15px] md:grid-cols-2 md:gap-[19px]">
        <LeaderboardCard />
        <WeeklySummaryCard className="md:row-span-2" />
        <MembershipCard />
      </div>
      <div className="mt-[15px] md:mt-[19px]">
        <ThisWeekCard />
      </div>
      <Feed className="mt-[15px] md:mt-[19px]" />
    </>
  )
}
