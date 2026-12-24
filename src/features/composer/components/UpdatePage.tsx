import { PenLine } from 'lucide-react'
import { useId } from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Card } from '@/components/ui/card'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { parseMode, type UpdateMode } from '../modes'
import { Composer } from './Composer'
import { MetricsMode } from './MetricsMode'
import { ModeTabs } from './ModeTabs'
import { PollComposer } from './PollComposer'

/**
 * The body of /update: the mode switch and what each mode shows. The mode is in the URL
 * (`?mode=update|showing-off|poll|metrics`), so Progress can link straight to Metrics, and switching
 * replaces the history entry instead of adding one per tap.
 */
export function UpdatePage() {
  const { isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const [params, setParams] = useSearchParams()
  const mode = parseMode(params.get('mode'))
  const ids = useId()
  const panelId = `${ids}-panel`

  function selectMode(next: UpdateMode) {
    setParams(
      (previous) => {
        const updated = new URLSearchParams(previous)
        updated.set('mode', next)
        return updated
      },
      { replace: true },
    )
  }

  // Without a backend there is nothing to post to or save: say so and offer no form.
  if (!isConfigured) {
    return (
      <Card>
        <EmptyState
          as="h2"
          icon={PenLine}
          title="Posting isn't available"
          description="This copy of The Mirror has no backend to post to."
        />
      </Card>
    )
  }
  if (!role) {
    if (access.isError) {
      return (
        <Card>
          <ErrorState
            as="h2"
            title="Update"
            message={toAppError(access.error).message}
            onRetry={() => void access.refetch()}
          />
        </Card>
      )
    }
    return (
      <Card>
        <LoadingState label="Checking your access…" />
      </Card>
    )
  }
  if (!canEnter(role) || !role.isMember) {
    return (
      <Card>
        <EmptyState
          as="h2"
          icon={PenLine}
          title="Only members can post"
          description="Updates, Showing Off posts and metrics are for members of the group."
        />
      </Card>
    )
  }

  return (
    <>
      <ModeTabs mode={mode} onChange={selectMode} idBase={`${ids}-tab`} panelId={panelId} />
      <div role="tabpanel" id={panelId} aria-labelledby={`${ids}-tab-${mode}`}>
        {mode === 'metrics' ? (
          <MetricsMode />
        ) : mode === 'poll' ? (
          <PollComposer />
        ) : (
          <Composer kind={mode === 'showing-off' ? 'showing_off' : 'update'} />
        )}
      </div>
    </>
  )
}
