// Dev-only entry for /preview.html: renders the real app routes with in-memory sample data, so every
// signed-in screen can be seen (and screenshotted) without a backend or a login.
//   /preview.html?p=/home            Home            ?p=/progress  ?p=/update  ?p=/profile
//   &checked=1   today's check-in is saved     &empty=1   no posts     &members=1   a waiting person
//   &nobody=1    no body check-ins   &admin=1   signed in as the Ghost (/ghost)   &waiting=1   not yet admitted
//   &nogoal=1    no personal goal
// Deep links work too: ?p=/home%3Fcheckin%3D1 or ?p=/home%3Freport%3D1.
// It is not part of the production build (vite builds index.html only) and is never linked.
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { routes } from '@/app/router'
import { Toaster } from '@/components/ui/sonner'
import { AccessServiceContext } from '@/features/access'
import { AuthProvider } from '@/features/auth'
import { CheckinServiceContext } from '@/features/checkins'
import { ComposerServiceContext } from '@/features/composer'
import { FeedServiceContext } from '@/features/feed'
import { GhostServiceContext } from '@/features/ghost'
import { HomeServiceContext } from '@/features/home'
import { MembershipServiceContext } from '@/features/membership'
import { NotificationServiceContext, PushServiceContext } from '@/features/notifications'
import { ProfileServiceContext } from '@/features/profile'
import { ProgressServiceContext } from '@/features/progress'
import { RatingsServiceContext } from '@/features/ratings'
import { ReportHistoryServiceContext, WeeklyReportServiceContext } from '@/features/weekly-report'
import { createQueryClient } from '@/lib/query/query-client'
import '@/styles/globals.css'
import { previewServices } from './preview-services'

const params = new URLSearchParams(window.location.search)
const flag = (name: string) => params.get(name) === '1'
const services = previewServices({
  checkedIn: flag('checked'),
  emptyFeed: flag('empty'),
  membership: flag('members'),
  noBody: flag('nobody'),
  admin: flag('admin'),
  waiting: flag('waiting'),
  noGoal: flag('nogoal'),
})
// `mode` is forwarded so /update?mode=metrics can be previewed (the page reads it from the URL).
const mode = params.get('mode')
const entry = `${params.get('p') ?? '/home'}${mode ? `?mode=${encodeURIComponent(mode)}` : ''}`
const router = createMemoryRouter(routes, { initialEntries: [entry] })
const queryClient = createQueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider service={services.auth} isConfigured>
        <AccessServiceContext value={services.access}>
          <MembershipServiceContext value={services.membership}>
            <FeedServiceContext value={services.feed}>
              <ComposerServiceContext value={services.composer}>
                <WeeklyReportServiceContext value={services.report}>
                  <ReportHistoryServiceContext value={services.history}>
                    <RatingsServiceContext value={services.ratings}>
                      <NotificationServiceContext value={services.notification}>
                        <CheckinServiceContext value={services.checkins}>
                          <PushServiceContext value={services.push}>
                            <ProfileServiceContext value={services.profile}>
                              <GhostServiceContext value={services.ghost}>
                                <HomeServiceContext value={services.home}>
                                  <ProgressServiceContext value={services.progress}>
                                    <RouterProvider router={router} />
                                  </ProgressServiceContext>
                                </HomeServiceContext>
                              </GhostServiceContext>
                            </ProfileServiceContext>
                          </PushServiceContext>
                        </CheckinServiceContext>
                      </NotificationServiceContext>
                    </RatingsServiceContext>
                  </ReportHistoryServiceContext>
                </WeeklyReportServiceContext>
              </ComposerServiceContext>
            </FeedServiceContext>
          </MembershipServiceContext>
        </AccessServiceContext>
      </AuthProvider>
      <Toaster />
    </QueryClientProvider>
  </StrictMode>,
)
