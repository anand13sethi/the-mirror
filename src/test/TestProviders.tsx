import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { AccessServiceContext, type AccessService } from '@/features/access'
import { AuthProvider, type AuthService } from '@/features/auth'
import { MembershipServiceContext, type MembershipService } from '@/features/membership'
import { fakeAccessService } from '@/test/fake-access-service'
import { fakeMembershipService } from '@/test/fake-membership-service'

type Props = {
  children: ReactNode
  service: AuthService
  queryClient: QueryClient
  /** Defaults to true so the real forms render. */
  isConfigured?: boolean
  /** Defaults to a service that says the signed-in person is a member. */
  accessService?: AccessService
  /** Defaults to one with nobody waiting and no proposals. */
  membershipService?: MembershipService
}

const DEFAULT_ACCESS_SERVICE = fakeAccessService()
const DEFAULT_MEMBERSHIP_SERVICE = fakeMembershipService()

/** The app's provider stack, with fake auth and access services. */
export function TestProviders({
  children,
  service,
  queryClient,
  isConfigured = true,
  accessService = DEFAULT_ACCESS_SERVICE,
  membershipService = DEFAULT_MEMBERSHIP_SERVICE,
}: Props) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider service={service} isConfigured={isConfigured}>
        <AccessServiceContext value={accessService}>
          <MembershipServiceContext value={membershipService}>{children}</MembershipServiceContext>
        </AccessServiceContext>
      </AuthProvider>
    </QueryClientProvider>
  )
}
