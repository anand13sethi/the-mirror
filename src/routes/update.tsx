import { PageHeader } from '@/components/layout/PageHeader'
import { Composer } from '@/features/composer'

/** The composer, which the Update item in both navigation surfaces opens. */
export function Component() {
  return (
    <>
      <PageHeader
        eyebrow="Share with the group"
        title="Update"
        subtitle="Post an update, or a Showing Off photo. Members see what you post."
      />
      <Composer />
    </>
  )
}
