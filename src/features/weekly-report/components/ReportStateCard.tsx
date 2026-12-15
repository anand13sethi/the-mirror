import type { LucideIcon } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import type { ReportView } from '../hooks/use-weekly-report'

const PUBLISHED_WHEN = 'The weekly report is published each Sunday at 11 PM IST.'

type ReportStateCardProps = {
  title: string
  icon: LucideIcon
  /** Any state but `ready`; a ready report is rendered by the card itself. */
  view: Exclude<ReportView, { status: 'ready' }>
  className?: string
}

/** The card for every state that has no report to show: loading, failed, empty or not yet set up. */
export function ReportStateCard({ title, icon, view, className }: ReportStateCardProps) {
  if (view.status === 'pending') {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <LoadingState label={`Loading ${title.toLowerCase()}…`} />
      </Card>
    )
  }
  if (view.status === 'failed') {
    return (
      <Card className={className}>
        <ErrorState as="h2" title={title} message={view.message} onRetry={view.retry} />
      </Card>
    )
  }
  return (
    <Card className={className}>
      <EmptyState
        as="h2"
        icon={icon}
        title={title}
        description={view.status === 'empty' ? `No report yet. ${PUBLISHED_WHEN}` : PUBLISHED_WHEN}
      />
    </Card>
  )
}
