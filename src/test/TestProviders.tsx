import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { AccessServiceContext, type AccessService } from '@/features/access'
import { AuthProvider, type AuthService } from '@/features/auth'
import { ComposerServiceContext, type ComposerService } from '@/features/composer'
import { FeedServiceContext, type FeedService } from '@/features/feed'
import { MembershipServiceContext, type MembershipService } from '@/features/membership'
import { WeeklyReportServiceContext, type WeeklyReportService } from '@/features/weekly-report'
import { fakeAccessService } from '@/test/fake-access-service'
import { fakeComposerService } from '@/test/fake-composer-service'
import { fakeFeedService } from '@/test/fake-feed-service'
import { fakeMembershipService } from '@/test/fake-membership-service'
import { fakeWeeklyReportService } from '@/test/fake-weekly-report-service'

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
  /** Defaults to one with no posts. */
  feedService?: FeedService
  /** Defaults to one that posts successfully. */
  composerService?: ComposerService
  /** Defaults to one with no published report. */
  weeklyReportService?: WeeklyReportService
}

const DEFAULT_ACCESS_SERVICE = fakeAccessService()
const DEFAULT_MEMBERSHIP_SERVICE = fakeMembershipService()
const DEFAULT_FEED_SERVICE = fakeFeedService()
const DEFAULT_COMPOSER_SERVICE = fakeComposerService()
const DEFAULT_WEEKLY_REPORT_SERVICE = fakeWeeklyReportService()

/** The app's provider stack, with fake auth and access services. */
export function TestProviders({
  children,
  service,
  queryClient,
  isConfigured = true,
  accessService = DEFAULT_ACCESS_SERVICE,
  membershipService = DEFAULT_MEMBERSHIP_SERVICE,
  feedService = DEFAULT_FEED_SERVICE,
  composerService = DEFAULT_COMPOSER_SERVICE,
  weeklyReportService = DEFAULT_WEEKLY_REPORT_SERVICE,
}: Props) {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider service={service} isConfigured={isConfigured}>
        <AccessServiceContext value={accessService}>
          <MembershipServiceContext value={membershipService}>
            <FeedServiceContext value={feedService}>
              <ComposerServiceContext value={composerService}>
                <WeeklyReportServiceContext value={weeklyReportService}>
                  {children}
                </WeeklyReportServiceContext>
              </ComposerServiceContext>
            </FeedServiceContext>
          </MembershipServiceContext>
        </AccessServiceContext>
      </AuthProvider>
    </QueryClientProvider>
  )
}
