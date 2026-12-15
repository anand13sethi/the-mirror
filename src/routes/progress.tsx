import { PageHeader } from '@/components/layout/PageHeader'
import { ProgressScreen } from '@/features/progress'

export function Component() {
  return (
    <>
      <PageHeader
        eyebrow="Your data, without the motivational poster"
        title="My Progress"
        subtitle="Track the things you can measure. Notice the things you can improve."
      />
      <ProgressScreen />
    </>
  )
}
