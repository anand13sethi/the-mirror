import { TrendingUp } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'

export function Component() {
  return (
    <>
      <PageHeader
        eyebrow="Your data, without the motivational poster"
        title="My Progress"
        subtitle="Track the things you can measure. Notice the things you can improve."
      />
      <Card>
        <EmptyState
          as="h2"
          icon={TrendingUp}
          title="Nothing measured yet"
          description="Fitness, body and vanity check-ins will live here. Missing data stays missing, never silently zero."
        />
      </Card>
    </>
  )
}
