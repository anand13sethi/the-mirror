/* eslint-disable react-refresh/only-export-components -- a test helper, never hot-reloaded */
import { QueryClient } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { vi } from 'vitest'
import type { BodyCheckin } from '@/features/checkins'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { fakeComposerService } from '@/test/fake-composer-service'
import { TestProviders } from '@/test/TestProviders'
import { UpdatePage } from './components/UpdatePage'

/** Shows the router's current search string, so a test can read what the page wrote to the URL. */
function LocationProbe() {
  const location = useLocation()
  return <output data-testid="search">{location.search}</output>
}

type Options = {
  /** Where the page opens, e.g. `/update?mode=metrics`. */
  entry?: string
  access?: typeof MEMBER
  isConfigured?: boolean
  service?: ReturnType<typeof fakeComposerService>
  body?: BodyCheckin[]
  /** Replaces the default check-in fake, e.g. to make reads fail. */
  checkins?: ReturnType<typeof fakeCheckinService>
}

/** Renders the whole Update page, in a router, with fake services. */
export function renderUpdatePage({
  entry = '/update',
  access = MEMBER,
  isConfigured = true,
  service = fakeComposerService(),
  body = [],
  checkins = fakeCheckinService({ body }),
}: Options = {}) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      composerService={service}
      checkinService={checkins}
    >
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route
            path="/update"
            element={
              <>
                <UpdatePage />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </TestProviders>,
  )
  return { service, checkins }
}

/** jsdom has no object URLs: a stand-in that hands out a distinct URL per file. */
export function stubObjectUrls() {
  let count = 0
  const create = vi.fn(() => `blob:preview-${++count}`)
  const revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }))
  return { create, revoke }
}

export { ADMIN, MEMBER, TEST_USER }
