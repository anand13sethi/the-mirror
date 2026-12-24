import { QueryClient } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeProgressService } from '@/test/fake-progress-service'
import { TestProviders } from '@/test/TestProviders'
import type { RangeKey } from '../ranges'
import type { ReceivedRating } from '../types'
import { MyRatings } from './MyRatings'

const PINNED_NOW = new Date('2026-12-15T10:00:00+05:30')

const rating = (postedAt: string, overrides: Partial<ReceivedRating> = {}): ReceivedRating => ({
  postId: `p-${postedAt}`,
  postedAt,
  ratedCount: 3,
  faceSkin: 3.5,
  hair: 4,
  presentation: 3,
  ...overrides,
})

function renderRatings(
  progress = fakeProgressService(),
  range: RangeKey = '3M',
  today = '2026-12-15',
) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      progressService={progress}
    >
      <MyRatings range={range} today={today} />
    </TestProviders>,
  )
  return progress
}

beforeEach(() => {
  vi.setSystemTime(PINNED_NOW)
})

describe('MyRatings (on Progress)', () => {
  it('is private to you, names nobody, and says scores are impressions', async () => {
    renderRatings()
    expect(await screen.findByRole('heading', { level: 2, name: 'My ratings' })).toBeInTheDocument()
    expect(screen.getByText('Only you can see these')).toBeInTheDocument()
    expect(screen.getByText(/No one who rated is named/)).toBeInTheDocument()
    expect(
      screen.getByText(/subjective impressions, not objective measurements/),
    ).toBeInTheDocument()
  })

  it('says so when nothing has been rated yet', async () => {
    renderRatings()
    expect(await screen.findByText(/No ratings yet/)).toBeInTheDocument()
  })

  it('charts one average per category, as a value out of 5, with a table behind it', async () => {
    renderRatings(
      fakeProgressService({
        ratings: [
          rating('2026-12-01T10:00:00+05:30', { faceSkin: 3, hair: 4 }),
          rating('2026-12-10T10:00:00+05:30', { faceSkin: 4, hair: 4 }),
        ],
      }),
    )
    for (const label of ['Face & Skin', 'Hair', 'Presentation']) {
      expect(await screen.findByRole('heading', { level: 3, name: label })).toBeInTheDocument()
    }
    const face = screen.getByRole('heading', { level: 3, name: 'Face & Skin' }).parentElement
    expect(
      within(face as HTMLElement).getByText('4.0 out of 5', { selector: 'p' }),
    ).toBeInTheDocument()
    expect(face).toHaveTextContent('1.0 higher than your first rated post in the last 3 months.')
    const hair = screen.getByRole('heading', { level: 3, name: 'Hair' }).parentElement
    expect(hair).toHaveTextContent('Same as your first rated post')
    expect(
      screen.getByRole('table', { name: 'Face & Skin average by day, the last 3 months' }),
    ).toBeInTheDocument()
  })

  it('joins two posts on one day into one point, weighted by who rated', async () => {
    renderRatings(
      fakeProgressService({
        ratings: [
          rating('2026-12-10T09:00:00+05:30', { faceSkin: 2, ratedCount: 1 }),
          rating('2026-12-10T18:00:00+05:30', { faceSkin: 4, ratedCount: 3 }),
        ],
      }),
    )
    const table = await screen.findByRole('table', {
      name: 'Face & Skin average by day, the last 3 months',
    })
    expect(within(table).getAllByRole('row')).toHaveLength(2) // header and one day
    expect(within(table).getByText('3.5 out of 5')).toBeInTheDocument()
    expect(within(table).getByText(/rated by 4 people/)).toBeInTheDocument()
  })

  it('says when the chosen range holds no rated posts', async () => {
    renderRatings(fakeProgressService({ ratings: [rating('2026-06-01T10:00:00+05:30')] }), '1M')
    expect(await screen.findAllByText('No rated posts in the last month.')).toHaveLength(3)
  })

  it('shows a safe message with a retry when the ratings cannot be read', async () => {
    const progress = fakeProgressService({ ratings: [rating('2026-12-10T10:00:00+05:30')] })
    progress.listReceivedRatings.mockRejectedValueOnce(new AppError('network'))
    renderRatings(progress)
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 3, name: 'Hair' })).toBeInTheDocument()
  })
})
