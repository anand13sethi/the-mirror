import { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeFeedService } from '@/test/fake-feed-service'
import { fakeHomeService } from '@/test/fake-home-service'
import { fakeRatingsService } from '@/test/fake-ratings-service'
import { TestProviders } from '@/test/TestProviders'
import type { FeedComment, FeedPost, ReactionEmoji, ReactionSummary } from '../types'
import { NO_FILTERS, REACTION_EMOJIS } from '../types'
import { Feed } from './Feed'

const { toast } = vi.hoisted(() => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }))
vi.mock('sonner', () => ({ toast }))

beforeEach(() => {
  toast.mockClear()
  toast.error.mockClear()
})

const NO_REACTIONS: ReactionSummary[] = REACTION_EMOJIS.map((emoji) => ({
  emoji,
  count: 0,
  mine: false,
  names: [],
}))

function withReaction(emoji: ReactionEmoji, count: number, mine = false): ReactionSummary[] {
  return NO_REACTIONS.map((reaction) =>
    reaction.emoji === emoji ? { emoji, count, mine, names: [] } : reaction,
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
  editedAt: null,
  poll: null,
  recap: null,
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
  body: 'Sleep 6h · No workout · 4K steps\nLosses: under 7 hours, the bed has filed a complaint, no workout, the gym sent a search party, under 8K steps, the chair has all the love. Bold strategy.',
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
  /** How many posts the Home count says wait for this member's rating. */
  pendingCount?: number
}

function renderFeed(
  service = fakeFeedService({ pages: [[ALICE_POST, MY_POST]], comments: [BOB_COMMENT] }),
  {
    access = MEMBER,
    accessError,
    isConfigured = true,
    ratingsService,
    pendingCount = 0,
  }: Options = {},
) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access, accessError)}
      feedService={service}
      ratingsService={ratingsService}
      homeService={fakeHomeService({ pendingRatings: pendingCount })}
    >
      <MemoryRouter>
        <Feed />
      </MemoryRouter>
    </TestProviders>,
  )
  return { service }
}

/** The article of the post that shows `text`. */
function cardOf(text: string): HTMLElement {
  const card = screen.getByText(text).closest('article')
  if (!card) throw new Error(`no post shows "${text}"`)
  return card
}

describe('Feed', () => {
  it('shows the empty state and calls nothing when Supabase is not configured', () => {
    const { service } = renderFeed(undefined, { isConfigured: false })
    expect(screen.getByRole('heading', { level: 2, name: 'From the circle' })).toBeInTheDocument()
    expect(screen.getByText('Updates from the group will show here.')).toBeInTheDocument()
    for (const call of Object.values(service)) expect(call).not.toHaveBeenCalled()
  })

  it('says there are no posts yet, when there are none', async () => {
    renderFeed(fakeFeedService())
    expect(await screen.findByText('No posts yet')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'From the circle' })).toBeInTheDocument()
  })

  it('shows posts in the order the service gives them, with the author, time and category', async () => {
    renderFeed()
    const newer = await screen.findByText('Ran five kilometres before work')
    const older = screen.getByText('Slept eight hours')
    // The service sends newest first; the feed keeps that order.
    expect(newer.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(
      within(cardOf('Ran five kilometres before work')).getByText('Workout'),
    ).toBeInTheDocument()
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Alice' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Test User' })).toBeInTheDocument()
  })

  it('gives a photo post its full height, and a text-only post half of it', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST, SHOWING_OFF_POST, CHECKIN_POST]] }))
    await screen.findByText('Ran five kilometres before work')
    const cards = screen.getAllByRole('article')
    expect(cards).toHaveLength(3)
    const [text, photo, checkin] = cards
    expect(within(photo!).getByRole('img', { name: /Photo from Alice/ })).toBeInTheDocument()
    expect(photo).toHaveClass('min-h-[468px]', 'sm:min-h-[480px]')
    for (const card of [text, checkin]) {
      expect(within(card!).queryByRole('img', { name: /Photo from/ })).not.toBeInTheDocument()
      expect(card).toHaveClass('min-h-[236px]', 'sm:min-h-[240px]')
    }
  })

  it('shows what a check-in logged, and the wins and losses, on the card itself', async () => {
    renderFeed(fakeFeedService({ pages: [[CHECKIN_POST]] }))
    expect(await screen.findByText('Sleep 6h · No workout · 4K steps')).toBeInTheDocument()
    expect(screen.getByText(/^Losses: under 7 hours/)).toBeInTheDocument()
    expect(screen.queryByText('A quiet one.')).not.toBeInTheDocument()
  })

  it('sets a text-only post as a large quote on a colour field, not as a missing photo', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]] }))
    // The button's name carries the quote itself, so a screen reader hears the post.
    const quote = await screen.findByRole('button', {
      name: "Open Alice's post, Workout: Ran five kilometres before work",
    })
    expect(quote).toHaveClass('bg-success-soft')
    expect(screen.queryByRole('img', { name: /Photo/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Photo unavailable')).not.toBeInTheDocument()
    expect(screen.queryByText('Tap to view')).not.toBeInTheDocument()
  })

  it('says who can see every post, quietly', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST, SHOWING_OFF_POST, CHECKIN_POST]] }))
    await screen.findByText('Ran five kilometres before work')
    const labels = screen.getAllByText(/^Visible to the circle/)
    expect(labels).toHaveLength(3)
    expect(screen.getByText(/Body metrics stay private/)).toBeInTheDocument()
    expect(screen.getByText(/Feedback is voluntary and attributed/)).toBeInTheDocument()
  })

  it('shows a photo with real alt text, a Tap to view hint, and the category', async () => {
    renderFeed(
      fakeFeedService({ pages: [[{ ...SHOWING_OFF_POST, body: 'New jacket, same excuses.' }]] }),
    )
    const photo = await screen.findByRole('img', {
      name: 'Photo from Alice: New jacket, same excuses.',
    })
    expect(photo).toHaveAttribute('src', 'https://signed.example.test/photo.jpg')
    expect(screen.getByText('Tap to view')).toBeInTheDocument()
    expect(within(screen.getByRole('article')).getByText('Grooming / Style')).toBeInTheDocument()
  })

  it('opens the photo fullscreen, closes it with Escape, and returns focus to the photo', async () => {
    renderFeed(fakeFeedService({ pages: [[SHOWING_OFF_POST]] }))
    const opener = await screen.findByRole('button', { name: 'View photo from Alice fullscreen' })
    await userEvent.click(opener)
    const viewer = await screen.findByRole('dialog', { name: 'Photo from Alice' })
    expect(within(viewer).getByRole('img', { name: 'Photo from Alice' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(opener).toHaveFocus())
  })

  it('closes the fullscreen photo with its button, and by tapping outside the photo', async () => {
    renderFeed(fakeFeedService({ pages: [[SHOWING_OFF_POST]] }))
    await userEvent.click(
      await screen.findByRole('button', { name: 'View photo from Alice fullscreen' }),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Close photo' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'View photo from Alice fullscreen' }))
    const dialog = await screen.findByRole('dialog', { name: 'Photo from Alice' })
    await userEvent.click(dialog)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens the whole post from a photo caption, and the photo from inside that sheet', async () => {
    renderFeed(
      fakeFeedService({ pages: [[{ ...SHOWING_OFF_POST, body: 'New jacket, same excuses.' }]] }),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'New jacket, same excuses.' }))
    const sheet = await screen.findByRole('dialog', { name: 'Alice, Grooming / Style' })
    await userEvent.click(within(sheet).getByRole('button', { name: /View photo from Alice/ }))
    // The sheet makes way for the photo, so only one dialog is ever open.
    expect(await screen.findByRole('dialog', { name: /Photo from Alice/ })).toBeInTheDocument()
    expect(
      screen.queryByRole('dialog', { name: 'Alice, Grooming / Style' }),
    ).not.toBeInTheDocument()
  })

  it('links every waiting post to its own page, loaded or not', async () => {
    const ratingsService = fakeRatingsService({
      pending: [
        { postId: 'post-3', authorName: 'Bob', createdAt: '2026-12-15T09:00:00Z' },
        { postId: 'post-1', authorName: 'Alice', createdAt: '2026-12-14T09:00:00Z' },
      ],
    })
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]] }), { ratingsService, pendingCount: 2 })
    await userEvent.click(await screen.findByRole('button', { name: 'Review' }))
    const sheet = await screen.findByRole('dialog', { name: 'Waiting for your rating' })
    const links = await within(sheet).findAllByRole('link', { name: 'Go to post' })
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/post/post-3', '/post/post-1'])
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

  it('shows a daily check-in as a check-in, and never offers to delete it', async () => {
    renderFeed(fakeFeedService({ pages: [[CHECKIN_POST]] }))
    expect(await screen.findByText('Daily check-in')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Comments, 0' }))
    await screen.findByRole('dialog')
    expect(screen.queryByRole('button', { name: 'Delete post' })).not.toBeInTheDocument()
  })

  it('never shows an email, a rating, or the signed-in person’s address', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST, MY_POST, SHOWING_OFF_POST]] }))
    await screen.findByText('Slept eight hours')
    expect(document.body).not.toHaveTextContent(/@/)
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
    expect(screen.queryByRole('heading', { name: 'Ratings' })).not.toBeInTheDocument()
  })

  it('keeps the ratings out of the card: a compact Review opens them, only on Showing Off', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST, SHOWING_OFF_POST]] }))
    await screen.findByText('Ran five kilometres before work')
    const showingOff = screen.getAllByRole('article')[1]
    if (!showingOff) throw new Error('post not found')
    expect(
      within(cardOf('Ran five kilometres before work')).queryByRole('button', { name: 'Review' }),
    ).not.toBeInTheDocument()
    await userEvent.click(within(showingOff).getByRole('button', { name: 'Review' }))
    expect(await screen.findByRole('heading', { name: 'Ratings' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save rating' })).toBeInTheDocument()
  })

  it('gives the author of a Showing Off post See reviews instead of Review', async () => {
    renderFeed(
      fakeFeedService({
        pages: [[{ ...SHOWING_OFF_POST, authorId: TEST_USER.id, authorName: 'Test User' }]],
      }),
    )
    expect(await screen.findByRole('button', { name: 'See reviews' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument()
  })

  it('gives the Ghost See ratings instead of Review, and members no read-only note', async () => {
    renderFeed(fakeFeedService({ pages: [[SHOWING_OFF_POST]] }), { access: ADMIN })
    expect(await screen.findByRole('button', { name: 'See ratings' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review' })).not.toBeInTheDocument()
  })

  it('reads no ratings for the page, only for the post whose sheet is opened', async () => {
    const SECOND_SHOWING_OFF: FeedPost = {
      ...SHOWING_OFF_POST,
      id: 'post-5',
      showingOffCategory: 'hair',
    }
    const ratingsService = fakeRatingsService()
    renderFeed(fakeFeedService({ pages: [[SHOWING_OFF_POST, ALICE_POST, SECOND_SHOWING_OFF]] }), {
      ratingsService,
    })
    await screen.findByText('Ran five kilometres before work')
    expect(ratingsService.getSummaries).not.toHaveBeenCalled()
    expect(ratingsService.getSummary).not.toHaveBeenCalled()
    await userEvent.click(screen.getAllByRole('button', { name: 'Review' })[0]!)
    await waitFor(() => expect(ratingsService.getSummary).toHaveBeenCalledTimes(1))
    expect(ratingsService.getSummary).toHaveBeenCalledWith({ postId: 'post-3' })
    expect(ratingsService.getSummaries).not.toHaveBeenCalled()
  })

  it('says how many Showing Off posts wait above the feed, and lists them when Review is pressed', async () => {
    const ratingsService = fakeRatingsService({
      pending: [{ postId: 'post-3', authorName: 'Bob', createdAt: '2026-12-15T09:00:00Z' }],
    })
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]] }), { ratingsService, pendingCount: 1 })
    const line = await screen.findByText('1 post is waiting for your rating.')
    const first = await screen.findByText('Ran five kilometres before work')
    expect(line.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The list itself is read only once it is asked for.
    expect(ratingsService.listPending).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Review' }))
    const sheet = await screen.findByRole('dialog', { name: 'Waiting for your rating' })
    expect(await within(sheet).findByText('Bob')).toBeInTheDocument()
    expect(ratingsService.listPending).toHaveBeenCalledWith({ limit: 5 })
  })

  it('hides the waiting list when nothing is waiting', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]] }))
    await screen.findByText('Ran five kilometres before work')
    expect(screen.queryByText(/waiting for your rating/)).not.toBeInTheDocument()
  })

  it('toggles your own reaction through the service', async () => {
    const { service } = renderFeed()
    await screen.findByText('Ran five kilometres before work')
    const post = cardOf('Ran five kilometres before work')
    await userEvent.click(
      within(post).getByRole('button', { name: 'Reactions, 2 so far. Choose a reaction' }),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Fire reaction, 2' }))
    await waitFor(() =>
      expect(service.setReaction).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        postId: 'post-1',
        emoji: '🔥',
        on: true,
      }),
    )
  })

  it('shows a reaction at once, before the server has answered', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST]] })
    service.setReaction.mockReturnValue(new Promise(() => {}))
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: /Reactions, 2 so far/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Fire reaction, 2' }))
    const pressed = await screen.findByRole('button', { name: 'Fire reaction, 3' })
    expect(pressed).toHaveAttribute('aria-pressed', 'true')
    expect(service.setReaction).toHaveBeenCalledTimes(1)
  })

  it('does not hold the other reactions or posts while one reaction is being sent', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST, MY_POST]] })
    service.setReaction.mockReturnValue(new Promise(() => {}))
    renderFeed(service)
    await userEvent.click(
      await screen.findByRole('button', { name: 'Reactions, 2 so far. Choose a reaction' }),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Fire reaction, 2' }))
    expect(await screen.findByRole('button', { name: 'Clapping hands reaction, 0' })).toBeEnabled()
    // Another post's reactions still work while the first request is in flight.
    await userEvent.click(
      within(cardOf('Slept eight hours')).getByRole('button', {
        name: 'Reactions, 1 so far, including yours. Choose a reaction',
      }),
    )
    expect(await screen.findByRole('button', { name: 'Clapping hands reaction, 0' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Fire reaction, 1' })).toBeEnabled()
    // Pressing it sends the second post's reaction at once, without waiting for the first.
    await userEvent.click(screen.getByRole('button', { name: 'Fire reaction, 1' }))
    expect(service.setReaction).toHaveBeenCalledTimes(2)
    expect(service.setReaction).toHaveBeenLastCalledWith(
      expect.objectContaining({ postId: MY_POST.id, emoji: '🔥', on: false }),
    )
  })

  it('sends a quick on-then-off pair in the order it was pressed', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST]] })
    const first = deferred()
    service.setReaction.mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: /Reactions, 2 so far/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Clapping hands reaction, 0' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Clapping hands reaction, 1' }))
    expect(service.setReaction).toHaveBeenCalledTimes(1)
    first.resolve()
    await waitFor(() => expect(service.setReaction).toHaveBeenCalledTimes(2))
    expect(service.setReaction.mock.calls.map(([input]) => input.on)).toEqual([true, false])
  })

  it('reads only the reactions of the posts touched, once, after the last reaction in a burst', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST]] })
    const first = deferred()
    service.setReaction.mockReturnValueOnce(first.promise).mockResolvedValue(undefined)
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: /Reactions, 2 so far/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Clapping hands reaction, 0' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Clapping hands reaction, 1' }))
    first.resolve()
    await waitFor(() => expect(service.setReaction).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(service.listReactions).toHaveBeenCalledTimes(1))
    expect(service.listReactions).toHaveBeenCalledWith({
      userId: TEST_USER.id,
      postIds: ['post-1'],
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(service.listReactions).toHaveBeenCalledTimes(1)
    // The page itself is not read again.
    expect(service.listPosts).toHaveBeenCalledTimes(1)
  })

  it('undoes a reaction that failed to send, with a short message, and reads only that post’s reactions', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST]] })
    service.setReaction.mockRejectedValueOnce(new AppError('network'))
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: /Reactions, 2 so far/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Fire reaction, 2' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't send your reaction, so it was undone."),
    )
    // Back to what it was: not chosen, and two people.
    expect(await screen.findByRole('button', { name: 'Fire reaction, 2' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await waitFor(() => expect(service.listReactions).toHaveBeenCalledTimes(1))
    expect(service.listPosts).toHaveBeenCalledTimes(1)
  })

  it('removes your own reaction when you press a reaction you already chose', async () => {
    const { service } = renderFeed()
    await screen.findByText('Slept eight hours')
    await userEvent.click(
      within(cardOf('Slept eight hours')).getByRole('button', {
        name: 'Reactions, 1 so far, including yours. Choose a reaction',
      }),
    )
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
    await userEvent.click(
      within(cardOf('Ran five kilometres before work')).getByRole('button', {
        name: /Reactions, 2 so far/,
      }),
    )
    const group = await screen.findByRole('group', { name: 'Reactions' })
    expect(within(group).getAllByRole('button')).toHaveLength(REACTION_EMOJIS.length)
  })

  it('shows the Ghost the counts with the reaction buttons disabled', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST]], comments: [BOB_COMMENT] }), {
      access: ADMIN,
    })
    await userEvent.click(await screen.findByRole('button', { name: /Reactions, 2 so far/ }))
    expect(await screen.findByRole('button', { name: 'Fire reaction, 2' })).toBeDisabled()
    expect(screen.getByText('Read-only: only members can react.')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'Comments, 1' }))
    expect(await screen.findByText('Great work')).toBeInTheDocument()
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument()
  })

  it('loads the next page of 20 when Load more is pressed', async () => {
    const page2: FeedPost = { ...ALICE_POST, id: 'post-9', body: 'The older one' }
    const service = fakeFeedService({ pages: [[ALICE_POST], [page2]] })
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('The older one')).toBeInTheDocument()
    // The next page starts just older than the last post of the first one.
    expect(service.listPosts).toHaveBeenLastCalledWith({
      userId: TEST_USER.id,
      filters: NO_FILTERS,
      cursor: { createdAt: ALICE_POST.createdAt, id: ALICE_POST.id },
    })
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('shows each post once when pages overlap', async () => {
    renderFeed(fakeFeedService({ pages: [[ALICE_POST], [ALICE_POST, MY_POST]] }))
    await userEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    await screen.findByText('Slept eight hours')
    expect(screen.getAllByText('Ran five kilometres before work')).toHaveLength(1)
  })

  it('offers delete only on your own post, inside its sheet, and asks first', async () => {
    const { service } = renderFeed()
    await screen.findByText('Slept eight hours')
    // Someone else's post: no delete in its sheet.
    await userEvent.click(
      within(cardOf('Ran five kilometres before work')).getByRole('button', {
        name: 'Comments, 1',
      }),
    )
    await screen.findByRole('dialog')
    expect(screen.queryByRole('button', { name: 'Delete post' })).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(
      within(cardOf('Slept eight hours')).getByRole('button', { name: 'Comments, 0' }),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }))
    expect(screen.getByText('Delete this post?')).toBeInTheDocument()
    expect(service.deletePost).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(service.deletePost).not.toHaveBeenCalled()
  })

  it('takes your own post out of the feed at once when you confirm, and says so', async () => {
    const own = {
      ...MY_POST,
      photoPath: 'test-user/p.jpg',
      photoUrl: 'https://signed.example.test/p',
    }
    const service = fakeFeedService({ pages: [[own, ALICE_POST]] })
    const held = deferred()
    service.deletePost.mockReturnValue(held.promise)
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 0' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    // Gone before the server has answered. The photo is removed by the database, not here.
    await waitFor(() =>
      expect(screen.queryByRole('article', { name: 'Post by Test User' })).toBeNull(),
    )
    expect(screen.getByText('Ran five kilometres before work')).toBeInTheDocument()
    expect(toast).toHaveBeenCalledWith('Post deleted')
    expect(service.deletePost).toHaveBeenCalledWith({ postId: 'post-2' })
    held.resolve()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(service.listPosts).toHaveBeenCalledTimes(1)
  })

  it('puts the post back, with a message, when the delete fails', async () => {
    const service = fakeFeedService({ pages: [[MY_POST, ALICE_POST]] })
    service.deletePost.mockRejectedValue(new AppError('network'))
    renderFeed(service)
    await userEvent.click(
      within(await screen.findByRole('article', { name: 'Post by Test User' })).getByRole(
        'button',
        { name: 'Comments, 0' },
      ),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't delete the post. It's back in the feed."),
    )
    expect(await screen.findByText('Slept eight hours')).toBeInTheDocument()
  })

  it('lets the Ghost delete any post, check-ins included, but not react or comment', async () => {
    const service = fakeFeedService({ pages: [[CHECKIN_POST]], comments: [BOB_COMMENT] })
    renderFeed(service, { access: ADMIN })
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 0' }))
    expect(screen.queryByLabelText('Add a comment')).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(service.deletePost).toHaveBeenCalledWith({ postId: 'post-4' }))
  })

  it('reads the comments only when the post is opened, and lists them', async () => {
    const { service } = renderFeed()
    await screen.findByText('Ran five kilometres before work')
    expect(service.listComments).not.toHaveBeenCalled()
    await userEvent.click(screen.getAllByRole('button', { name: 'Comments, 1' })[0]!)
    expect(await screen.findByText('Great work')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()
    expect(service.listComments).toHaveBeenCalledWith({ postId: 'post-1' })
  })

  it('refuses an empty comment and one over 500 characters, without calling the service', async () => {
    const { service } = renderFeed()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Comments, 1' }))[0]!)
    const box = await screen.findByLabelText('Add a comment')
    await userEvent.type(box, '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    expect(await screen.findByText('Write a comment first.')).toBeInTheDocument()

    fireEvent.change(box, { target: { value: 'a'.repeat(501) } })
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    expect(await screen.findByText('Use 500 characters or fewer.')).toBeInTheDocument()
    expect(service.addComment).not.toHaveBeenCalled()
  })

  it('posts a valid comment on the right post', async () => {
    const { service } = renderFeed()
    await userEvent.click((await screen.findAllByRole('button', { name: 'Comments, 1' }))[0]!)
    const box = await screen.findByLabelText('Add a comment')
    await userEvent.type(box, '  Keep going  ')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    await waitFor(() =>
      expect(service.addComment).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        postId: 'post-1',
        body: 'Keep going',
        mentionIds: [],
      }),
    )
  })

  it('shows only a fixed message when a reaction fails, never the server text', async () => {
    const service = fakeFeedService({ pages: [[ALICE_POST]] })
    service.setReaction.mockRejectedValue(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderFeed(service)
    await userEvent.click(await screen.findByRole('button', { name: /Reactions, 2 so far/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Fire reaction, 2' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(JSON.stringify(toast.error.mock.calls)).not.toMatch(/socket|10\.0\.0\.1/)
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

  it('signs a failed photo again on its own, once, without reading the feed again', async () => {
    const service = fakeFeedService({ pages: [[SHOWING_OFF_POST]] })
    renderFeed(service)
    const photo = await screen.findByRole('img', { name: 'Photo from Alice' })
    fireEvent.error(photo)
    await waitFor(() => expect(service.signPhoto).toHaveBeenCalledTimes(1))
    expect(service.signPhoto).toHaveBeenCalledWith({
      userId: TEST_USER.id,
      path: 'author-1/photo.jpg',
    })
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Photo from Alice' })).toHaveAttribute(
        'src',
        'https://signed.example.test/resigned/author-1/photo.jpg',
      ),
    )
    fireEvent.error(screen.getByRole('img', { name: 'Photo from Alice' }))
    expect(service.signPhoto).toHaveBeenCalledTimes(1)
    expect(service.listPosts).toHaveBeenCalledTimes(1)
  })

  it('shows a safe message when the access check fails', async () => {
    renderFeed(undefined, { accessError: new AppError('auth') })
    expect(await screen.findByRole('alert')).toHaveTextContent('You need to sign in')
  })
})

/** A promise the test settles by hand, to hold a request open for as long as it needs. */
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
