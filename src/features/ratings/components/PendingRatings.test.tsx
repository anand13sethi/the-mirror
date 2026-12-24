import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeRatingsService } from '@/test/fake-ratings-service'
import { TestProviders } from '@/test/TestProviders'
import { PENDING_LIMIT } from '../labels'
import type { PendingRating } from '../types'
import { PendingRatings } from './PendingRatings'

const NEWER: PendingRating = {
  postId: 'post-2',
  authorName: 'Alice',
  createdAt: '2026-12-15T10:00:00Z',
}

const OLDER: PendingRating = {
  postId: 'post-1',
  authorName: 'Bob',
  createdAt: '2026-12-14T10:00:00Z',
}

function renderPending(service = fakeRatingsService({ pending: [NEWER, OLDER] }), enabled = true) {
  const { container } = render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      ratingsService={service}
    >
      <MemoryRouter>
        <PendingRatings enabled={enabled} />
      </MemoryRouter>
    </TestProviders>,
  )
  return { service, container }
}

describe('PendingRatings', () => {
  it('lists the posts to rate, newest first, with the author and the time', async () => {
    const { service } = renderPending()
    expect(
      await screen.findByRole('heading', { name: 'Waiting for your rating' }),
    ).toBeInTheDocument()
    const alice = screen.getByText('Alice')
    const bob = screen.getByText('Bob')
    expect(alice.compareDocumentPosition(bob) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getAllByText('shared a Showing Off post,', { exact: false })).toHaveLength(2)
    expect(service.listPending).toHaveBeenCalledWith({ limit: PENDING_LIMIT })
  })

  it('opens each post on its own page, so it works however far down the feed it is', async () => {
    renderPending()
    await screen.findByRole('heading', { name: 'Waiting for your rating' })
    const links = screen.getAllByRole('link', { name: 'Go to post' })
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/post/post-2', '/post/post-1'])
  })

  it('asks for at most five posts', () => {
    expect(PENDING_LIMIT).toBe(5)
  })

  it('is hidden when the list is empty', async () => {
    const { service, container } = renderPending(fakeRatingsService({ pending: [] }))
    await waitFor(() => expect(service.listPending).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('reads nothing and shows nothing when it is not enabled (not a member)', async () => {
    const { service, container } = renderPending(undefined, false)
    // Give any stray call a chance to run before asserting it did not.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(service.listPending).not.toHaveBeenCalled()
    expect(container).toBeEmptyDOMElement()
  })

  it('says "Former member" when the author can no longer be read', async () => {
    renderPending(fakeRatingsService({ pending: [{ ...OLDER, authorName: null }] }))
    expect(await screen.findByText('Former member')).toBeInTheDocument()
  })

  it('never shows an email address', async () => {
    renderPending()
    await screen.findByText('Alice')
    expect(document.body).not.toHaveTextContent(/@/)
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })

  it('shows a safe message, with a retry, when the list cannot be read', async () => {
    const service = fakeRatingsService({ pending: [NEWER] })
    service.listPending.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderPending(service)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Alice')).toBeInTheDocument()
  })
})
