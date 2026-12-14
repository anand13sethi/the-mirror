import { Inbox } from 'lucide-react'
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
      <Card>
        <EmptyState
          as="h2"
          icon={Inbox}
          title="The feed is empty"
          description="Updates from your group will land here. Until then, enjoy the peace and quiet."
        />
      </Card>
    </>
  )
}
