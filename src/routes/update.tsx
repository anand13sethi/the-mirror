import { PenLine } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/card'

/** Placeholder for the composer, which the Update item in both navigation surfaces opens. */
export function Component() {
  return (
    <>
      <PageHeader eyebrow="Composer" title="Update" />
      <Card>
        <EmptyState
          as="h2"
          icon={PenLine}
          title="Posting comes next"
          description="Updates will be posted from here."
        />
      </Card>
    </>
  )
}
