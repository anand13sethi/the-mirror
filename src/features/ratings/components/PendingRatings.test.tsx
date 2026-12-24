import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeHomeService } from '@/test/fake-home-service'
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

function renderPending(
  service = fakeRatingsService({ pending: [NEWER, OLDER] }),
  { enabled = true, count = 2 } = {},
) {
  const home = fakeHomeService({ pendingRatings: count })
  const { container } = render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      ratingsService={service}
      homeService={home}
    >
      <MemoryRouter>
        <PendingRatings enabled={enabled} />
      </MemoryRouter>
    </TestProviders>,
  )
  return { service, home, container }
}

async function openSheet() {
  await userEvent.click(await screen.findByRole('button', { name: 'Review' }))
  return screen.findByRole('dialog', { name: 'Waiting for your rating' })
}

describe('PendingRatings', () => {
  it('says how many posts wait, and reads no list until Review is pressed', async () => {
    const { service } = renderPending()
    expect(await screen.findByText('2 posts are waiting for your rating.')).toBeInTheDocument()
    expect(service.listPending).not.toHaveBeenCalled()
  })

  it('uses the singular for one post', async () => {
    renderPending(undefined, { count: 1 })
    expect(await screen.findByText('1 post is waiting for your rating.')).toBeInTheDocument()
  })

  it('lists the posts to rate in the sheet, newest first, with the author and the time', async () => {
    const { service } = renderPending()
    const dialog = await openSheet()
    const alice = await within(dialog).findByText('Alice')
    const bob = within(dialog).getByText('Bob')
    expect(alice.compareDocumentPosition(bob) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      within(dialog).getAllByText('shared a Showing Off post,', { exact: false }),
    ).toHaveLength(2)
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

  it('is hidden when there is nothing to rate', async () => {
    const { home, container } = renderPending(fakeRatingsService({ pending: [] }), { count: 0 })
    await waitFor(() => expect(home.counts).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it('reads nothing and shows nothing when it is not enabled (not a member)', async () => {
    const { service, container } = renderPending(undefined, { enabled: false })
    // Give any stray call a chance to run before asserting it did not.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(service.listPending).not.toHaveBeenCalled()
    expect(container).toBeEmptyDOMElement()
  })

  it('says "Former member" when the author can no longer be read', async () => {
    renderPending(fakeRatingsService({ pending: [{ ...OLDER, authorName: null }] }), { count: 1 })
    const dialog = await openSheet()
    expect(await within(dialog).findByText('Former member')).toBeInTheDocument()
  })

  it('never shows an email address', async () => {
    renderPending()
    const dialog = await openSheet()
    await within(dialog).findByText('Alice')
    expect(document.body).not.toHaveTextContent(/@/)
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })

  it('shows a safe message, with a retry, when the list cannot be read', async () => {
    const service = fakeRatingsService({ pending: [NEWER] })
    service.listPending.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderPending(service, { count: 1 })
    await openSheet()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Alice')).toBeInTheDocument()
  })
})
