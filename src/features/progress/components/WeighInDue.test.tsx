import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CheckinServiceContext, istDay, istWeekStart, type BodyCheckin } from '@/features/checkins'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { TestProviders } from '@/test/TestProviders'
import { WeighInDue } from './WeighInDue'

const PINNED_NOW = new Date('2026-12-15T10:00:00+05:30')
const WEEK_START = istWeekStart(istDay(PINNED_NOW))

const thisWeek: BodyCheckin = {
  id: 'b1',
  weekStart: WEEK_START,
  isJoin: false,
  weightKg: 80.2,
  waistCm: null,
  bodyFatPct: null,
}

type Options = { body?: BodyCheckin[]; access?: typeof MEMBER; fails?: boolean }

function renderDue({ body = [], access = MEMBER, fails = false }: Options = {}) {
  const checkins = fakeCheckinService({ body })
  if (fails) checkins.listBodyCheckins.mockRejectedValue(new AppError('network'))
  render(
    <MemoryRouter>
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        accessService={fakeAccessService(access)}
      >
        <CheckinServiceContext value={checkins}>
          <WeighInDue />
        </CheckinServiceContext>
      </TestProviders>
    </MemoryRouter>,
  )
  return checkins
}

beforeEach(() => {
  vi.setSystemTime(PINNED_NOW)
  window.localStorage.clear()
})

describe('WeighInDue (on Home)', () => {
  it('asks quietly when this week’s weigh-in is open, and shows no numbers', async () => {
    renderDue({ body: [{ ...thisWeek, weekStart: '2026-12-07' }] })
    expect(await screen.findByText('This week’s weigh-in is open')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add this week’s values' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/\d+(\.\d)? ?kg/)
  })

  it('opens the weigh-in sheet right there, without leaving the page', async () => {
    renderDue()
    await userEvent.click(await screen.findByRole('button', { name: 'Add this week’s values' }))
    expect(await screen.findByRole('dialog', { name: 'Weekly weigh-in' })).toBeInTheDocument()
  })

  it('is gone once this week’s values are saved', async () => {
    const checkins = renderDue({ body: [thisWeek] })
    await waitFor(() => expect(checkins.listBodyCheckins).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByText('This week’s weigh-in is open')).not.toBeInTheDocument(),
    )
    expect(screen.queryByRole('button', { name: 'Add this week’s values' })).not.toBeInTheDocument()
  })

  it('is not shown to someone who is not a member, and does not read body data for them', async () => {
    const checkins = renderDue({ access: NON_MEMBER })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText('This week’s weigh-in is open')).not.toBeInTheDocument()
    expect(checkins.listBodyCheckins).not.toHaveBeenCalled()
  })

  it('is not shown to Ghost, who gets no body data', async () => {
    const checkins = renderDue({ access: ADMIN })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText('This week’s weigh-in is open')).not.toBeInTheDocument()
    expect(checkins.listBodyCheckins).not.toHaveBeenCalled()
  })

  it('shows nothing, and no error, when the read fails', async () => {
    const checkins = renderDue({ fails: true })
    await waitFor(() => expect(checkins.listBodyCheckins).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText('This week’s weigh-in is open')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
