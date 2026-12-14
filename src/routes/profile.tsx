import { CircleUser } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'
import { SignOutButton } from '@/features/auth'

export function Component() {
  return (
    <>
      <PageHeader
        eyebrow="Your account"
        title="Profile"
        subtitle="The public-facing version of your ongoing renovation project."
        actions={<SignOutButton />}
      />
      <Card>
        <EmptyState
          as="h2"
          icon={CircleUser}
          title="Nothing to renovate yet"
          description="Your profile and preferences will live here. Your email is never shown to the group."
        />
      </Card>
    </>
  )
}
