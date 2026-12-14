import { Users } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'

export function Component() {
  return (
    <>
      <PageHeader
        eyebrow="Private group"
        title="Your Group"
        subtitle="A small group chat, except your excuses have a leaderboard."
      />
      <Card>
        <EmptyState
          as="h2"
          icon={Users}
          title="No one here yet"
          description="Members, the weekly leaderboard and membership votes will live here. Nobody gets in unilaterally."
        />
      </Card>
    </>
  )
}
