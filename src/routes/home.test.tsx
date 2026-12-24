import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import type { LatestReport } from '@/features/weekly-report'
import { fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { fakeWeeklyReportService } from '@/test/fake-weekly-report-service'
import { TestProviders } from '@/test/TestProviders'
import { Component as Home } from './home'

// A Tuesday afternoon in India, well inside the check-in window.
const NOW = new Date('2026-12-15T15:00:00+05:30')

const REPORT: LatestReport = {
  weekStart: '2026-12-07',
  publishedAt: '2026-12-13T18:25:00Z',
  members: [
    {
      userId: 'u-alice',
      displayName: 'Alice',
      sleepDays: 7,
      workoutDays: 3,
      stepsDays: 3,
      targetsHit: 3,
      score: 100,
      streak: 2,
    },
  ],
}

function renderHome(path: string, { report = REPORT }: { report?: LatestReport | null } = {}) {
  const router = createMemoryRouter([{ path: '/home', Component: Home }], {
    initialEntries: [path],
  })
  const checkins = fakeCheckinService({
    checkedIn: [
      { userId: 'u-alice', displayName: 'Alice', checkedIn: true },
      { userId: 'u-bob', displayName: 'Bob', checkedIn: false },
    ],
  })
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      accessService={fakeAccessService(MEMBER)}
      checkinService={checkins}
      weeklyReportService={fakeWeeklyReportService({ report })}
    >
      <RouterProvider router={router} />
    </TestProviders>,
  )
  return { router, checkins }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => vi.useRealTimers())

describe('Home', () => {
  it('names the IST day above the greeting', async () => {
    renderHome('/home')
    expect(await screen.findByText('Tuesday, 15 December')).toBeInTheDocument()
  })

  it('shows who has checked in today, beside the other cards', async () => {
    renderHome('/home')
    expect(await screen.findByRole('heading', { level: 2, name: 'Checked in today' })).toBeVisible()
    expect(screen.getByText('1 of 2')).toBeInTheDocument()
  })

  it('opens nothing when it is not asked to', async () => {
    renderHome('/home')
    await screen.findByRole('button', { name: 'Check in' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('Home deep links', () => {
  it('/home?checkin=1 opens the check-in, then drops the link from the address', async () => {
    const { router } = renderHome('/home?checkin=1')
    expect(await screen.findByRole('dialog', { name: 'Check in' })).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(router.state.location.pathname).toBe('/home')
  })

  it('/home?report=1 opens the weekly report, then drops the link from the address', async () => {
    const { router } = renderHome('/home?report=1')
    expect(await screen.findByRole('dialog', { name: 'The week in full' })).toBeInTheDocument()
    await waitFor(() => expect(router.state.location.search).toBe(''))
  })

  it('keeps any other part of the address when it drops a link', async () => {
    const { router } = renderHome('/home?from=push&checkin=1')
    await screen.findByRole('dialog', { name: 'Check in' })
    await waitFor(() => expect(router.state.location.search).toBe('?from=push'))
  })

  it('drops /home?report=1 without opening anything when no report is published', async () => {
    const { router } = renderHome('/home?report=1', { report: null })
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not open the check-in again after it is closed', async () => {
    const { router } = renderHome('/home?checkin=1')
    await screen.findByRole('dialog', { name: 'Check in' })
    await waitFor(() => expect(router.state.location.search).toBe(''))
    await screen.findByRole('button', { name: 'Close' }).then((button) => button.click())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
