import { PageHeader } from '@/components/layout/PageHeader'
import { ProgressScreen } from '@/features/progress'

export function Component() {
  return (
    <>
      <PageHeader
        eyebrow="Your check-ins and targets"
        title="My Progress"
        subtitle="Track the things you can measure. Notice the things you can improve."
      />
      <ProgressScreen />
    </>
  )
}
