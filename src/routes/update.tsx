import { PageHeader } from '@/components/layout/PageHeader'
import { UpdatePage } from '@/features/composer'

/** What the Update item in both navigation surfaces opens: an update, a Showing Off post, or metrics. */
export function Component() {
  return (
    <>
      <PageHeader
        title="Leave a little evidence."
        subtitle="A workout, a thought, a meal, a milestone. A photo if you like. No performance required."
      />
      <UpdatePage />
    </>
  )
}
