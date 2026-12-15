import { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeFeedService } from '@/test/fake-feed-service'
import { fakeRatingsService } from '@/test/fake-ratings-service'
import { TestProviders } from '@/test/TestProviders'
import type { FeedComment, FeedPost, ReactionEmoji, ReactionSummary } from '../types'
import { REACTION_EMOJIS } from '../types'
import { Feed } from './Feed'

const NO_REACTIONS: ReactionSummary[] = REACTION_EMOJIS.map((emoji) => ({
  emoji,
  count: 0,
  mine: false,
}))

function withReaction(emoji: ReactionEmoji, count: number, mine = false): ReactionSummary[] {
  return NO_REACTIONS.map((reaction) =>
    reaction.emoji === emoji ? { emoji, count, mine } : reaction,
  )
}

const ALICE_POST: FeedPost = {
  id: 'post-1',
  kind: 'update',
  authorId: 'author-1',
  authorName: 'Alice',
  createdAt: '2026-12-15T10:00:00Z',
  updateCategory: 'workout',
  showingOffCategory: null,
  body: 'Ran five kilometres before work',
  photoUrl: null,
  photoPath: null,
  reactions: withReaction('🔥', 2),
  commentCount: 1,
}

const MY_POST: FeedPost = {
  ...ALICE_POST,
  id: 'post-2',
  authorId: TEST_USER.id,
  authorName: 'Test User',
  body: 'Slept eight hours',
  updateCategory: 'general',
  reactions: withReaction('🔥', 1, true),
  commentCount: 0,
}

const SHOWING_OFF_POST: FeedPost = {
  ...ALICE_POST,
  id: 'post-3',
  kind: 'showing_off',
  updateCategory: null,
  showingOffCategory: 'grooming',
  body: '',
  photoUrl: 'https://signed.example.test/photo.jpg',
  photoPath: 'author-1/photo.jpg',
  reactions: NO_REACTIONS,
  commentCount: 0,
}

const CHECKIN_POST: FeedPost = {
  ...ALICE_POST,
  id: 'post-4',
  authorId: TEST_USER.id,
  authorName: 'Test User',
  kind: 'checkin',
  updateCategory: null,
  body: '',
  reactions: NO_REACTIONS,
  commentCount: 0,
}

const BOB_COMMENT: FeedComment = {
  id: 'comment-1',
  authorId: 'author-2',
  authorName: 'Bob',
  body: 'Great work',
  createdAt: '2026-12-15T11:00:00Z',
}

type Options = {
  access?: typeof MEMBER
  accessError?: Error
  isConfigured?: boolean
  ratingsService?: ReturnType<typeof fakeRatingsService>
}

function renderFeed(
  service = fakeFeedService({ pages: [[ALICE_POST, MY_POST]], comments: [BOB_COMMENT] }),
  { access = MEMBER, accessError, isConfigured = true, ratingsService }: Options = {},
) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access, accessError)}
      feedService={service}
      ratingsService={ratingsService}
    >
      <Feed />
    </TestProviders>,
  )
  return { service }
}

describe('Feed', () => {
  it('shows the empty state and calls nothing when Supabase is not configured', () => {
    const { service } = renderFeed(undefined, { isConfigured: false })
    expect(screen.getByRole('heading', { level: 2, name: 'Feed' })).toBeInTheDocument()
    expect(screen.getByText('Updates from the group will show here.')).toBeInTheDocument()
    for (const call of Object.values(service)) expect(call).not.toHaveBeenCalled()
  })

  it('says there are no posts yet, when there are none', async () => {
    renderFeed(fakeFeedService())
    expect(await screen.findByText('No posts yet')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Feed' })).toBeInTheDocument()
  })

  it('shows posts in the order the service gives them, with the author, time and category', async () => {
    renderFeed()
    const newer = await screen.findByText('Ran five kilometres before work')
    const older = screen.getByText('Slept eight hours')
    // The service sends newest first; the feed keeps that order.
    expect(newer.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText('Workout')).toBeInTheDocument()
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Alice' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Test User' })).toBeInTheDocument()
  })

  it('shows a Showing Off photo with a neutral alt text and its category', async () => {
    renderFeed(fakeFeedService({ pages: [[SHOWING_OFF_POST]] }))
    const photo = await screen.findByRole('img', { name: 'Photo from Alice' })
    expect(photo).toHaveAttribute('src', 'https://signed.example.test/photo.jpg')
    expect(screen.getByText('Grooming / Style')).toBeInTheDocument()
  })

  it('shows Photo unavailable on a post whose photo cannot be signed, and still shows the others', async () => {
    const broken: FeedPost = {
      ...SHOWING_OFF_POST,
      id: 'post-5',
      photoUrl: null,
      photoPath: 'author-1/gone.jpg',
    }
    renderFeed(fakeFeedService({ pages: [[broken, ALICE_POST]] }))
    expect(await screen.findByText('Photo unavailable')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Photo from Alice' })).not.toBeInTheDocument()
    expect(screen.getByText('Ran five kilometres before work')).toBeInTheDocument()
  })

  it('shows a daily check-in as a check-in, with no delete button', async () => {
    renderFeed(fakeFeedService({ pages: [[CHECKIN_POST]] }))
    expect(await screen.findByText('Daily check-in')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete post' })).not.toBeInTheDocument()
  })

  it('never shows an email, a rating, or the signed-in person’s address', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST, MY_POST, SHOWING_OFF_POST]] }))
    await screen.findByText('Slept eight hours')
    expect(document.body).not.toHaveTextContent(/@/)
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })

  it('gives a Showing Off post a ratings panel, and no other post one', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST, SHOWING_OFF_POST]] }))
    await screen.findByText('Grooming / Style')
    expect(await screen.findAllByRole('heading', { name: 'Ratings' })).toHaveLength(1)
    const showingOff = screen.getByText('Grooming / Style').closest('li')
    if (!showingOff) throw new Error('post not found')
    expect(within(showingOff).getByRole('button', { name: 'Save rating' })).toBeInTheDocument()
    const update = screen.getByText('Ran five kilometres before work').closest('li')
    if (!update) throw new Error('post not found')
    expect(within(update).queryByRole('heading', { name: 'Ratings' })).not.toBeInTheDocument()
  })

  it('reads the ratings of every Showing Off post on the page in one request', async () => {
    const SECOND_SHOWING_OFF: FeedPost = {
      ...SHOWING_OFF_POST,
      id: 'post-5',
      showingOffCategory: 'hair',
    }
    const ratingsService = fakeRatingsService()
    renderFeed(fakeFeedService({ pages: [[SHOWING_OFF_POST, ALICE_POST, SECOND_SHOWING_OFF]] }), {
      ratingsService,
    })
    await waitFor(() => expect(ratingsService.getSummaries).toHaveBeenCalled())
    expect(ratingsService.getSummaries).toHaveBeenCalledTimes(1)
    expect(ratingsService.getSummaries).toHaveBeenCalledWith({ postIds: ['post-3', 'post-5'] })
    // Each panel is answered from the batch, so no post asks for its own summary.
    expect(ratingsService.getSummary).not.toHaveBeenCalled()
  })

  it('lists the Showing Off posts to rate above the feed, when there are some', async () => {
    const ratingsService = fakeRatingsService({
      pending: [{ postId: 'post-3', authorName: 'Bob', createdAt: '2026-12-15T09:00:00Z' }],
    })
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]] }), { ratingsService })
    const heading = await screen.findByRole('heading', { name: 'Waiting for your rating' })
    expect(screen.getByText('Bob')).toBeInTheDocument()
    const first = screen.getByText('Ran five kilometres before work')
    expect(heading.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(ratingsService.listPending).toHaveBeenCalledWith({ limit: 5 })
  })

  it('hides the waiting list when nothing is waiting', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]] }))
    await screen.findByText('Ran five kilometres before work')
    expect(
      screen.queryByRole('heading', { name: 'Waiting for your rating' }),
    ).not.toBeInTheDocument()
  })

  it('toggles your own reaction through the service', async () => {
    const { service } = renderFeed()
    await screen.findByText('Ran five kilometres before work')
    const post = screen.getByText('Ran five kilometres before work').closest('li')
    if (!post) throw new Error('post not found')
    await userEvent.click(within(post).getByRole('button', { name: 'Fire reaction, 2' }))
    await waitFor(() =>
      expect(service.setReaction).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        postId: 'post-1',
        emoji: '🔥',
        on: true,
      }),
    )
  })

  it('removes your own reaction when you press a reaction you already chose', async () => {
    const { service } = renderFeed()
    const mine = await screen.findByRole('button', { name: 'Fire reaction, 1' })
    expect(mine).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(mine)
    await waitFor(() =>
      expect(service.setReaction).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        postId: 'post-2',
        emoji: '🔥',
        on: false,
      }),
    )
  })

  it('offers exactly the six reactions', async () => {
    renderFeed()
    await screen.findByText('Ran five kilometres before work')
    const group = screen.getAllByRole('group', { name: 'Reactions' })[0]
    if (!group) throw new Error('no reactions group')
    expect(within(group).getAllByRole('button')).toHaveLength(REACTION_EMOJIS.length)
  })

  it('shows the Ghost the counts with the reaction buttons disabled', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]], comments: [BOB_COMMENT] }), {
      access: ADMIN,
    })
    const button = await screen.findByRole('button', { name: 'Fire reaction, 2' })
    expect(button).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Comments (1)' }))
    expect(await screen.findByText('Great work')).toBeInTheDocument()
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument()
  })

  it('loads the next page of 20 when Load more is pressed', async () => {
    const page2: FeedPost = { ...ALICE_POST, id: 'post-9', body: 'The older one' }
    const service = fakeFeedService({ pages: [[ALICE_POST], [page2]] })
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('The older one')).toBeInTheDocument()
    expect(service.listPosts).toHaveBeenLastCalledWith({ userId: TEST_USER.id, offset: 1 })
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('shows each post once when pages overlap', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST], [ALICE_POST, MY_POST]] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    await screen.findByText('Slept eight hours')
    expect(screen.getAllByText('Ran five kilometres before work')).toHaveLength(1)
  })

  it('offers delete only on your own post, and asks first', async () => {
    const { service } = renderFeed()
    await screen.findByText('Slept eight hours')
    const mine = screen.getByText('Slept eight hours').closest('li')
    if (!mine) throw new Error('post not found')
    expect(within(mine).getByRole('button', { name: 'Delete post' })).toBeInTheDocument()

    const others = screen.getByText('Ran five kilometres before work').closest('li')
    if (!others) throw new Error('post not found')
    expect(within(others).queryByRole('button', { name: 'Delete post' })).not.toBeInTheDocument()

    await userEvent.click(within(mine).getByRole('button', { name: 'Delete post' }))
    expect(within(mine).getByText('Delete this post?')).toBeInTheDocument()
    expect(service.deletePost).not.toHaveBeenCalled()

    await userEvent.click(within(mine).getByRole('button', { name: 'Cancel' }))
    expect(service.deletePost).not.toHaveBeenCalled()
  })

  it('deletes your own post once you confirm, with its photo path', async () => {
    const own = {
      ...MY_POST,
      photoPath: 'test-user/p.jpg',
      photoUrl: 'https://signed.example.test/p',
    }
    const service = fakeFeedService({ pages: [[own]] })
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() =>
      expect(service.deletePost).toHaveBeenCalledWith({
        postId: 'post-2',
        photoPath: 'test-user/p.jpg',
      }),
    )
  })

  it('reads the comments only when they are opened, and lists them', async () => {
    const { service } = renderFeed()
    await screen.findByText('Ran five kilometres before work')
    expect(service.listComments).not.toHaveBeenCalled()
    await userEvent.click(screen.getAllByRole('button', { name: 'Comments (1)' })[0]!)
    expect(await screen.findByText('Great work')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()
    expect(service.listComments).toHaveBeenCalledWith({ postId: 'post-1' })
  })

  it('refuses an empty comment and one over 500 characters, without calling the service', async () => {
    const { service } = renderFeed()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Comments (1)' }))[0]!)
    const input = await screen.findAllByLabelText('Add a comment')
    const box = input[0]!
    await userEvent.type(box, '   ')
    await userEvent.click(screen.getAllByRole('button', { name: 'Comment' })[0]!)
    expect(await screen.findByText('Write a comment first.')).toBeInTheDocument()

    fireEvent.change(box, { target: { value: 'a'.repeat(501) } })
    await userEvent.click(screen.getAllByRole('button', { name: 'Comment' })[0]!)
    expect(await screen.findByText('Use 500 characters or fewer.')).toBeInTheDocument()
    expect(service.addComment).not.toHaveBeenCalled()
  })

  it('posts a valid comment on the right post', async () => {
    const { service } = renderFeed()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Comments (1)' }))[0]!)
    const box = (await screen.findAllByLabelText('Add a comment'))[0]!
    await userEvent.type(box, '  Keep going  ')
    await userEvent.click(screen.getAllByRole('button', { name: 'Comment' })[0]!)
    await waitFor(() =>
      expect(service.addComment).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        postId: 'post-1',
        body: 'Keep going',
      }),
    )
  })

  it('shows a safe message when a reaction fails, never the server text', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST]] })
    service.setReaction.mockRejectedValue(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Fire reaction, 2' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
  })

  it('clears a reaction error once you delete a post next', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST, MY_POST]] })
    service.setReaction.mockRejectedValueOnce(new AppError('network'))
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Fire reaction, 2' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't reach the server")

    const mine = screen.getByText('Slept eight hours').closest('li')
    if (!mine) throw new Error('post not found')
    await userEvent.click(within(mine).getByRole('button', { name: 'Delete post' }))
    await userEvent.click(within(mine).getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('shows a safe message, with a retry, when the feed cannot be read', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST]] })
    service.listPosts.mockRejectedValueOnce(
      new AppError('forbidden', { cause: new Error('permission denied for table posts') }),
    )
    renderFeed(service)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("You don't have access to that.")
    expect(alert).not.toHaveTextContent(/permission denied|posts/)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Ran five kilometres before work')).toBeInTheDocument()
  })

  it('asks for fresh photo links once when a photo fails to load', async () => {
    const service = fakeFeedService({ pages: [[SHOWING_OFF_POST]] })
    renderFeed(service)
    const photo = await screen.findByRole('img', { name: 'Photo from Alice' })
    const before = service.listPosts.mock.calls.length
    fireEvent.error(photo)
    await waitFor(() => expect(service.listPosts.mock.calls.length).toBeGreaterThan(before))
    const after = service.listPosts.mock.calls.length
    fireEvent.error(photo)
    expect(service.listPosts.mock.calls.length).toBe(after)
  })

  it('shows a safe message when the access check fails', async () => {
    renderFeed(undefined, { accessError: new AppError('auth') })
    expect(await screen.findByRole('alert')).toHaveTextContent('You need to sign in')
  })
})
