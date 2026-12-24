import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from 'sonner'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeProgressService } from '@/test/fake-progress-service'
import { TestProviders } from '@/test/TestProviders'
import type { ProgressPhoto } from '../types'
import { ProgressPhotos } from './ProgressPhotos'

vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }))

// Tuesday 15 December 2026: this week starts Monday 14 December.
const PINNED_NOW = new Date('2026-12-15T10:00:00+05:30')

const photo = (
  id: string,
  weekStart: string,
  url: string | null = `https://p.example.test/${id}`,
) => ({ id, weekStart, path: `me/${id}.jpg`, url }) satisfies ProgressPhoto

function renderPhotos(progress = fakeProgressService()) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      progressService={progress}
    >
      <ProgressPhotos />
    </TestProviders>,
  )
  return progress
}

beforeEach(() => {
  vi.setSystemTime(PINNED_NOW)
  vi.mocked(toast).mockClear()
})

describe('ProgressPhotos', () => {
  it('is private: says so, and says where the photos never go', async () => {
    renderPhotos()
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Progress photos' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Only you can see these')).toBeInTheDocument()
    expect(screen.getByText(/Never in the feed, the leaderboard or a report/)).toBeInTheDocument()
    expect(await screen.findByText(/No photos yet/)).toBeInTheDocument()
  })

  it('adds this week’s photo and then says the week is taken', async () => {
    const progress = renderPhotos()
    await screen.findByText(/No photos yet/)
    const file = new File(['x'], 'me.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText('Choose a progress photo'), file)
    await waitFor(() => expect(progress.addPhoto).toHaveBeenCalledWith(TEST_USER.id, file))
    expect(toast).toHaveBeenCalledWith('Photo added for this week.')
    expect(await screen.findByRole('img', { name: /Progress photo, week of/ })).toBeInTheDocument()
  })

  it('offers no add button when this week already has its photo', async () => {
    renderPhotos(fakeProgressService({ photos: [photo('a', '2026-12-14')] }))
    expect(await screen.findByText(/You added this week’s photo/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add this week/ })).not.toBeInTheDocument()
  })

  it('shows the server’s refusal in words, not its detail', async () => {
    const progress = fakeProgressService()
    progress.addPhoto.mockRejectedValue(
      new AppError('validation', { message: 'You already added a photo this week.' }),
    )
    renderPhotos(progress)
    await screen.findByText(/No photos yet/)
    await userEvent.upload(
      screen.getByLabelText('Choose a progress photo'),
      new File(['x'], 'me.jpg', { type: 'image/jpeg' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You already added a photo this week.',
    )
  })

  it('lists photos newest first and compares the oldest with the newest, then and now', async () => {
    renderPhotos(
      fakeProgressService({
        photos: [photo('c', '2026-12-07'), photo('b', '2026-11-23'), photo('a', '2026-11-02')],
      }),
    )
    expect(
      await screen.findByRole('heading', { level: 3, name: 'Then and now' }),
    ).toBeInTheDocument()
    const compare = screen.getByRole('heading', { level: 3, name: 'Then and now' })
      .parentElement as HTMLElement
    const images = within(compare).getAllByRole('img')
    expect(images.map((image) => image.getAttribute('src'))).toEqual([
      'https://p.example.test/a',
      'https://p.example.test/c',
    ])
    await userEvent.selectOptions(within(compare).getByLabelText('Then'), 'b')
    expect(within(compare).getAllByRole('img')[0]).toHaveAttribute(
      'src',
      'https://p.example.test/b',
    )
  })

  it('has no comparison for one photo, and says when a photo cannot be shown', async () => {
    renderPhotos(fakeProgressService({ photos: [photo('a', '2026-11-02', null)] }))
    expect(await screen.findByText('This photo can’t be shown right now.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Then and now' })).not.toBeInTheDocument()
  })

  it('asks before removing, then removes the photo', async () => {
    const progress = renderPhotos(fakeProgressService({ photos: [photo('a', '2026-12-07')] }))
    await userEvent.click(
      await screen.findByRole('button', { name: /Remove the photo from the week of 7 Dec/ }),
    )
    expect(progress.deletePhoto).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Remove it' }))
    await waitFor(() => expect(progress.deletePhoto).toHaveBeenCalledWith('a'))
    expect(await screen.findByText(/No photos yet/)).toBeInTheDocument()
  })

  it('keeps the photo when removal is cancelled', async () => {
    const progress = renderPhotos(fakeProgressService({ photos: [photo('a', '2026-12-07')] }))
    await userEvent.click(await screen.findByRole('button', { name: /Remove the photo/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(progress.deletePhoto).not.toHaveBeenCalled()
    expect(screen.getByRole('img', { name: /Progress photo/ })).toBeInTheDocument()
  })

  it('shows a safe message with a retry when the photos cannot be read', async () => {
    const progress = fakeProgressService()
    progress.listPhotos.mockRejectedValueOnce(new AppError('network'))
    renderPhotos(progress)
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(/No photos yet/)).toBeInTheDocument()
  })
})
