import type { LucideIcon } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import type { ReportView } from '../hooks/use-weekly-report'

const PUBLISHED_WHEN = 'The weekly report is published each Sunday at 11:55 PM IST.'

type ReportStateProps = {
  title: string
  icon: LucideIcon
  /** Any state but `ready`; a ready report is rendered by the caller itself. */
  view: Exclude<ReportView, { status: 'ready' }>
  className?: string
}

/**
 * What shows in place of a report that is not there to show: loading, failed, empty or not yet set
 * up. It has no surface of its own, so it can sit inside whatever panel holds the report.
 */
export function ReportStateCard({ title, icon, view, className }: ReportStateProps) {
  if (view.status === 'pending') {
    return (
      <div className={className}>
        <h2>{title}</h2>
        <LoadingState label={`Loading ${title.toLowerCase()}…`} />
      </div>
    )
  }
  if (view.status === 'failed') {
    return (
      <div className={className}>
        <ErrorState as="h2" title={title} message={view.message} onRetry={view.retry} />
      </div>
    )
  }
  return (
    <div className={className}>
      <EmptyState
        as="h2"
        icon={icon}
        title={title}
        description={view.status === 'empty' ? `No report yet. ${PUBLISHED_WHEN}` : PUBLISHED_WHEN}
      />
    </div>
  )
}
