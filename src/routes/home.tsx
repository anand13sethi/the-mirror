import { CalendarDays, Inbox, Trophy, Vote } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'
import { useAuth } from '@/features/auth'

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
        eyebrow={`${today(now)} · Your group`}
        title={`${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}.`}
        subtitle="A little progress beats another elaborate excuse."
      />
      {/* Top row: the leaderboard next to the weekly summary, stacked on phones. The membership
          card sits under the leaderboard. Placeholders only: no numbers, no names. */}
      <div className="grid gap-[15px] md:grid-cols-2 md:gap-[19px]">
        <Card>
          <EmptyState
            as="h2"
            icon={Trophy}
            title="Leaderboard"
            description="The weekly ranking will show here."
          />
        </Card>
        <Card className="md:row-span-2">
          <EmptyState
            as="h2"
            icon={CalendarDays}
            title="Week summary"
            description="The weekly report will show here."
          />
        </Card>
        <Card>
          <EmptyState
            as="h2"
            icon={Vote}
            title="Membership"
            description="Proposals and votes will show here."
          />
        </Card>
      </div>
      <Card className="mt-[15px] md:mt-[19px]">
        <EmptyState
          as="h2"
          icon={Inbox}
          title="Feed"
          description="Updates from the group will show here."
        />
      </Card>
    </>
  )
}
