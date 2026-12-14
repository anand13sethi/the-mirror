import { CenteredPage } from '@/components/layout/CenteredPage'
import { ErrorState } from '@/components/common/ErrorState'
import { Card } from '@/components/ui/card'

/** Route-level error boundary. Deliberately generic: React Router already logs the real error. */
export function RouteError() {
  return (
    <CenteredPage>
      <Card className="w-full">
        <ErrorState
          as="h1"
          message="That page failed to load. Not your fault, probably."
          onRetry={() => window.location.reload()}
          retryLabel="Reload page"
        />
      </Card>
    </CenteredPage>
  )
}
