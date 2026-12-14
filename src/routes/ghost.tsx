import { Ghost } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { Notice } from '@/components/ui/notice'

export function Component() {
  return (
    <>
      <PageHeader
        eyebrow="Restricted platform console"
        title="The Ghost"
        subtitle="Global administration. Invisible to ordinary members, not exempt from audit logs."
        actions={<Badge variant="warning">Prototype only</Badge>}
      />
      <Notice className="mb-4">
        This is a visual concept only. No privileged actions are implemented. Production access must
        be enforced server-side with strong authentication and audited.
      </Notice>
      <Card>
        <EmptyState
          as="h2"
          icon={Ghost}
          title="Nothing to administer"
          description="Users, groups, moderation and the audit history will live here, someday, behind a very sturdy door."
        />
      </Card>
    </>
  )
}
