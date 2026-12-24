/* eslint-disable react-refresh/only-export-components -- a test helper, never hot-reloaded */
import { QueryClient } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import type { MemberSummary } from '@/features/membership'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeFeedService } from '@/test/fake-feed-service'
import { fakeMembershipService } from '@/test/fake-membership-service'
import { fakeRatingsService } from '@/test/fake-ratings-service'
import { TestProviders } from '@/test/TestProviders'
import { REACTION_EMOJIS, type FeedPost } from './types'

export { ADMIN, MEMBER, TEST_USER }

/** A post by Alice, as the service would give it. Override what a test cares about. */
export function makePost(overrides: Partial<FeedPost> = {}): FeedPost {
  return {
    id: 'post-1',
    kind: 'update',
    authorId: 'author-1',
    authorName: 'Alice',
    createdAt: new Date().toISOString(),
    editedAt: null,
    updateCategory: 'general',
    showingOffCategory: null,
    body: 'Ran five kilometres before work',
    photoUrl: null,
    photoPath: null,
    reactions: REACTION_EMOJIS.map((emoji) => ({ emoji, count: 0, mine: false, names: [] })),
    commentCount: 0,
    poll: null,
    recap: null,
    ...overrides,
  }
}

export const MEMBERS: MemberSummary[] = [
  { id: TEST_USER.id, displayName: TEST_USER.displayName },
  { id: 'author-1', displayName: 'Alice' },
  { id: 'author-2', displayName: 'Bob' },
  { id: 'author-3', displayName: 'Asha Rao' },
]

type Options = {
  access?: typeof MEMBER
  service?: ReturnType<typeof fakeFeedService>
  ratingsService?: ReturnType<typeof fakeRatingsService>
  members?: MemberSummary[]
  /** Where the router starts. */
  entry?: string
}

/** Shows the router's current path, so a test can see where a link or a redirect went. */
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="path">{location.pathname}</output>
}

/** Renders `children` under the app's providers and a router, with fake services. */
export function renderWithFeed(
  children: ReactNode,
  {
    access = MEMBER,
    service = fakeFeedService(),
    ratingsService,
    members = MEMBERS,
    entry = '/',
  }: Options = {},
) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={fakeAccessService(access)}
      feedService={service}
      ratingsService={ratingsService}
      membershipService={fakeMembershipService({ members })}
    >
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/post/:id" element={children} />
          <Route path="*" element={children} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </TestProviders>,
  )
  return { service }
}
