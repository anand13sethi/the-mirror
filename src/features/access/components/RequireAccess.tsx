import { Outlet } from 'react-router'
import { ErrorState } from '@/components/common/ErrorState'
import { FullPageLoading } from '@/components/common/FullPageLoading'
import { CenteredPage } from '@/components/layout/CenteredPage'
import { Card } from '@/components/ui/card'
import { SignOutButton, useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { canEnter, useAccess } from '../hooks/use-access'
import { WaitingForApproval } from './WaitingForApproval'

function AccessGate() {
  const access = useAccess()

  // Decide on the data first: a failed background refresh keeps the last known answer, and a
  // member must not be thrown out because one request failed.
  if (access.data) {
    if (canEnter(access.data)) return <Outlet />
    return (
      <WaitingForApproval onCheckAgain={() => void access.refetch()} checking={access.isFetching} />
    )
  }
  if (access.isError) {
    return (
      <CenteredPage>
        <Card className="w-full">
          <ErrorState
            as="h1"
            message={toAppError(access.error).message}
            onRetry={() => void access.refetch()}
          />
          <div className="flex justify-center pb-3">
            <SignOutButton />
          </div>
        </Card>
      </CenteredPage>
    )
  }
  // Unknown yet: show nothing of the group until the database has answered.
  return <FullPageLoading />
}

/**
 * Layout route inside `RequireAuth`: only members (and the Ghost) get past. Everyone else signed
 * in sees "Waiting for approval". Without Supabase configuration nobody can sign in, so there is
 * nothing to ask and the gate steps aside. A convenience, not security: row level security is the
 * real boundary.
 */
export function RequireAccess() {
  const { isConfigured } = useAuth()
  if (!isConfigured) return <Outlet />
  return <AccessGate />
}
