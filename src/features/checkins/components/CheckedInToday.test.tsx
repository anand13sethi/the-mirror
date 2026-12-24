import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ADMIN, fakeAccessService, MEMBER, NON_MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { TestProviders } from '@/test/TestProviders'
import type { CheckedInMember } from '../types'
import { CheckedInToday } from './CheckedInToday'

const MEMBERS: CheckedInMember[] = [
  { userId: 'u-1', displayName: 'Alice', checkedIn: true },
  { userId: 'u-2', displayName: 'Bob', checkedIn: false },
  { userId: 'u-3', displayName: 'Cara', checkedIn: true },
]

function renderRow(access: typeof MEMBER = MEMBER, isConfigured = true) {
  const checkins = fakeCheckinService({ checkedIn: MEMBERS })
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      checkinService={checkins}
    >
      <CheckedInToday />
    </TestProviders>,
  )
  return checkins
}

describe('CheckedInToday', () => {
  it('shows each member, says who has checked in, and counts them', async () => {
    renderRow()
    const list = await screen.findByRole('list')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(within(list).getByLabelText('Alice: checked in')).toBeInTheDocument()
    expect(within(list).getByLabelText('Bob: not yet')).toBeInTheDocument()
    expect(within(list).getByLabelText('Cara: checked in')).toBeInTheDocument()
    expect(screen.getByText('2 of 3')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Checked in today' })).toBeInTheDocument()
  })

  it('shows names and a yes or no only: no numbers from the check-in and no email', async () => {
    renderRow()
    await screen.findByRole('list')
    expect(document.body).not.toHaveTextContent('@')
    expect(document.body).not.toHaveTextContent(/sleep|steps|workout/i)
  })

  it('is shown to the Ghost too, who may read it', async () => {
    renderRow(ADMIN)
    expect(await screen.findByRole('list')).toBeInTheDocument()
  })

  it('renders nothing, and asks for nothing, for someone outside the group', async () => {
    const checkins = renderRow(NON_MEMBER)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(checkins.listCheckedInToday).not.toHaveBeenCalled()
  })

  it('asks for nothing without a backend', async () => {
    const checkins = renderRow(MEMBER, false)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(checkins.listCheckedInToday).not.toHaveBeenCalled()
  })
})
