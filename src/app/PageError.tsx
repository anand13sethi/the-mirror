import { ErrorState } from '@/components/common/ErrorState'
import { Card } from '@/components/ui/card'

/**
 * Error boundary for pages inside the app shell. It renders in the shell's content area, so the
 * sidebar and navigation survive a page crash. Generic on purpose: React Router logs the error.
 */
export function PageError() {
  return (
    <Card>
      <ErrorState
        as="h1"
        message="That page failed to load. Not your fault, probably."
        onRetry={() => window.location.reload()}
        retryLabel="Reload page"
      />
    </Card>
  )
}
