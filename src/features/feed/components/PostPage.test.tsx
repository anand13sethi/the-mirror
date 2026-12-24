import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeFeedService } from '@/test/fake-feed-service'
import { ADMIN, makePost, renderWithFeed } from '../test-render'
import { PostPage } from './PostPage'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const renderPage = (
  service: ReturnType<typeof fakeFeedService>,
  id = 'post-1',
  access?: typeof ADMIN,
) =>
  renderWithFeed(<PostPage postId={id} />, {
    service,
    entry: `/post/${id}`,
    ...(access ? { access } : {}),
  })

describe('PostPage', () => {
  it('opens a post that is not in the feed, by id, in the post sheet', async () => {
    const service = fakeFeedService()
    service.getPost.mockResolvedValue(makePost({ id: 'old-post', body: 'From long ago' }))
    renderPage(service, 'old-post')
    const sheet = await screen.findByRole('dialog', { name: 'Alice, General update' })
    expect(within(sheet).getByText('From long ago')).toBeInTheDocument()
    expect(service.getPost).toHaveBeenCalledWith({ userId: 'user-1', postId: 'old-post' })
    expect(service.listPosts).not.toHaveBeenCalled()
  })

  it('says calmly that the post is gone when it was deleted or never existed', async () => {
    const service = fakeFeedService()
    service.getPost.mockRejectedValue(new AppError('not_found'))
    renderPage(service)
    expect(await screen.findByRole('heading', { name: "This post isn't here" })).toBeInTheDocument()
    expect(screen.getByText('It may have been deleted.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the feed' })).toHaveAttribute('href', '/home')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows a safe message, with a retry, for any other failure', async () => {
    const service = fakeFeedService()
    service.getPost.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up') }),
    )
    service.getPost.mockResolvedValueOnce(makePost())
    renderPage(service)
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't reach the server")
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('goes to Home when the sheet is closed on a link opened cold', async () => {
    const service = fakeFeedService()
    service.getPost.mockResolvedValue(makePost())
    renderPage(service)
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/home'))
  })

  it('removes the post at once on delete and leaves for Home', async () => {
    const service = fakeFeedService()
    service.getPost.mockResolvedValue(makePost({ authorId: 'user-1', authorName: 'Test User' }))
    renderPage(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(service.deletePost).toHaveBeenCalledWith({ postId: 'post-1' }))
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/home'))
    expect(toast).toHaveBeenCalledWith('Post deleted')
  })

  it('lets the Ghost read and delete, but not react or comment', async () => {
    const service = fakeFeedService()
    service.getPost.mockResolvedValue(makePost())
    renderPage(service, 'post-1', ADMIN)
    expect(await screen.findByRole('button', { name: 'Delete post' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit text' })).not.toBeInTheDocument()
  })
})
