import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { AccessServiceContext, type AccessService } from '@/features/access'
import { AuthProvider, type AuthService } from '@/features/auth'
import { CheckinServiceContext, type CheckinService } from '@/features/checkins'
import { ComposerServiceContext, type ComposerService } from '@/features/composer'
import { FeedServiceContext, type FeedService } from '@/features/feed'
import { HomeServiceContext, type HomeService } from '@/features/home'
import { MembershipServiceContext, type MembershipService } from '@/features/membership'
import {
  NotificationServiceContext,
  PushServiceContext,
  type NotificationService,
  type PushService,
} from '@/features/notifications'
import { ProgressServiceContext, type ProgressService } from '@/features/progress'
import { RatingsServiceContext, type RatingsService } from '@/features/ratings'
import { WeeklyReportServiceContext, type WeeklyReportService } from '@/features/weekly-report'
import { fakeAccessService } from '@/test/fake-access-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { fakeComposerService } from '@/test/fake-composer-service'
import { fakeFeedService } from '@/test/fake-feed-service'
import { fakeHomeService } from '@/test/fake-home-service'
import { fakeMembershipService } from '@/test/fake-membership-service'
import { fakeNotificationService } from '@/test/fake-notification-service'
import { fakeProgressService } from '@/test/fake-progress-service'
import { fakePushService } from '@/test/fake-push-service'
import { fakeRatingsService } from '@/test/fake-ratings-service'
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
  /** Defaults to one with no ratings and nothing pending. */
  ratingsService?: RatingsService
  /** Defaults to one with no notifications and both preferences on. */
  notificationService?: NotificationService
  /** Defaults to one with no check-ins saved. */
  checkinService?: CheckinService
  /** Defaults to one where this browser is not subscribed. */
  pushService?: PushService
  /** Defaults to one where every Home count is zero. */
  homeService?: HomeService
  /** Defaults to one with no goal, no photos and no ratings. */
  progressService?: ProgressService
}

const DEFAULT_ACCESS_SERVICE = fakeAccessService()
const DEFAULT_MEMBERSHIP_SERVICE = fakeMembershipService()
const DEFAULT_FEED_SERVICE = fakeFeedService()
const DEFAULT_COMPOSER_SERVICE = fakeComposerService()
const DEFAULT_WEEKLY_REPORT_SERVICE = fakeWeeklyReportService()
const DEFAULT_RATINGS_SERVICE = fakeRatingsService()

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
  ratingsService = DEFAULT_RATINGS_SERVICE,
  notificationService,
  checkinService,
  pushService,
  homeService,
  progressService,
}: Props) {
  // One fresh fake per render tree, so notification and check-in state and call counts never carry between tests.
  const [fallbackNotificationService] = useState(() => fakeNotificationService())
  const [fallbackCheckinService] = useState(() => fakeCheckinService())
  const [fallbackPushService] = useState(() => fakePushService())
  const [fallbackHomeService] = useState(() => fakeHomeService())
  const [fallbackProgressService] = useState(() => fakeProgressService())
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider service={service} isConfigured={isConfigured}>
        <AccessServiceContext value={accessService}>
          <MembershipServiceContext value={membershipService}>
            <FeedServiceContext value={feedService}>
              <ComposerServiceContext value={composerService}>
                <WeeklyReportServiceContext value={weeklyReportService}>
                  <RatingsServiceContext value={ratingsService}>
                    <NotificationServiceContext
                      value={notificationService ?? fallbackNotificationService}
                    >
                      <CheckinServiceContext value={checkinService ?? fallbackCheckinService}>
                        <PushServiceContext value={pushService ?? fallbackPushService}>
                          <HomeServiceContext value={homeService ?? fallbackHomeService}>
                            <ProgressServiceContext
                              value={progressService ?? fallbackProgressService}
                            >
                              {children}
                            </ProgressServiceContext>
                          </HomeServiceContext>
                        </PushServiceContext>
                      </CheckinServiceContext>
                    </NotificationServiceContext>
                  </RatingsServiceContext>
                </WeeklyReportServiceContext>
              </ComposerServiceContext>
            </FeedServiceContext>
          </MembershipServiceContext>
        </AccessServiceContext>
      </AuthProvider>
    </QueryClientProvider>
  )
}
