import { CalendarDays, Plus, Trophy } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/features/auth'
import { Feed } from '@/features/feed'
import { MembershipCard } from '@/features/membership'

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
  const now = new Date()
  const firstName = user?.displayName.split(/\s+/)[0]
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
      {/* Top row: the leaderboard next to the weekly summary, stacked on phones. The membership
          card sits under the leaderboard. The leaderboard and week summary are placeholders: no numbers,
          no names. */}
      <div className="grid gap-[15px] md:grid-cols-2 md:gap-[19px]">
        <Card>
          <EmptyState
            as="h2"
            icon={Trophy}
            title="Leaderboard"
            description="The weekly ranking will show here."
          />
        </Card>
        <Card className="md:row-span-2 md:flex md:items-center">
          <EmptyState
            as="h2"
            className="w-full"
            icon={CalendarDays}
            title="Week summary"
            description="The weekly report will show here."
          />
        </Card>
        <MembershipCard />
      </div>
      <Feed className="mt-[15px] md:mt-[19px]" />
    </>
  )
}
