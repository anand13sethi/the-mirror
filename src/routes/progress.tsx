import { Suspense } from 'react'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/layout/PageHeader'
import { ProgressScreen } from '@/features/progress'

export function Component() {
  return (
    <>
      <PageHeader
        title="Progress without the spreadsheet."
        subtitle="Your week, your private numbers, and the receipts."
      />
      <Suspense fallback={<LoadingState label="Loading your progress…" />}>
        <ProgressScreen />
      </Suspense>
    </>
  )
}
