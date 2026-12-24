import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeFeedService } from '@/test/fake-feed-service'
import { ADMIN, makePost, renderWithFeed, TEST_USER } from '../test-render'
import { REACTION_EMOJIS, type FeedPost, type RecapAward } from '../types'
import { Feed } from './Feed'

const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

beforeEach(() => {
  toast.mockClear()
  toast.error.mockClear()
})
afterEach(() => vi.restoreAllMocks())

/** A `listPosts` call whose filters include these. */
const withFilters = (filters: object): unknown => {
  const inner: unknown = expect.objectContaining(filters)
  return expect.objectContaining({ filters: inner })
}

const reactions = (
  overrides: Record<string, { count: number; mine?: boolean; names?: string[] }>,
) =>
  REACTION_EMOJIS.map((emoji) => ({
    emoji,
    count: overrides[emoji]?.count ?? 0,
    mine: overrides[emoji]?.mine ?? false,
    names: overrides[emoji]?.names ?? [],
  }))

function renderFeed(
  posts: FeedPost[],
  options: Parameters<typeof renderWithFeed>[1] & {
    comments?: Parameters<typeof fakeFeedService>[0]
  } = {},
) {
  const service = options.service ?? fakeFeedService({ pages: [posts] })
  return renderWithFeed(<Feed />, { ...options, service })
}

const POLL_POST = makePost({
  id: 'poll-1',
  kind: 'poll',
  updateCategory: null,
  body: 'Long walk: morning or evening?',
  poll: [
    {
      id: 'o1',
      label: 'Morning',
      voters: [{ userId: 'author-2', name: 'Bob' }],
    },
    { id: 'o2', label: 'Evening', voters: [] },
  ],
})

describe('Feed: who reacted', () => {
  it('names the people who chose each reaction in the popover, with You first', async () => {
    renderFeed([
      makePost({
        reactions: reactions({
          '🔥': { count: 3, mine: true, names: ['Asha', 'Ravi'] },
          '💪': { count: 1, names: ['Meera'] },
        }),
      }),
    ])
    await userEvent.click(await screen.findByRole('button', { name: /Reactions, 4 so far/ }))
    const who = await screen.findByRole('list', { name: 'Who reacted' })
    const lines = within(who)
      .getAllByRole('listitem')
      .map((line) => line.textContent)
    expect(lines).toEqual(['🔥Fire:  You, Asha, Ravi', '💪Flexed biceps:  Meera'])
  })

  it('shows the same names in the post sheet', async () => {
    renderFeed([
      makePost({ reactions: reactions({ '👏': { count: 2, names: ['Asha', 'Ravi'] } }) }),
    ])
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 0' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('list', { name: 'Who reacted' })).toHaveTextContent('Asha, Ravi')
  })

  it('shows no names for a post nobody reacted to', async () => {
    renderFeed([makePost()])
    await userEvent.click(await screen.findByRole('button', { name: 'React to this post' }))
    expect(screen.queryByRole('list', { name: 'Who reacted' })).not.toBeInTheDocument()
  })
})

describe('Feed: offline', () => {
  it('pauses reactions, comments and votes, and says why', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    const { service } = renderFeed([makePost(), POLL_POST])
    await userEvent.click(
      (await screen.findAllByRole('button', { name: 'React to this post' }))[0]!,
    )
    expect(await screen.findByRole('button', { name: 'Fire reaction, 0' })).toBeDisabled()
    expect(screen.getByText(/You're offline, so reactions are paused/)).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')

    await userEvent.click(screen.getAllByRole('button', { name: 'Comments, 0' })[0]!)
    expect(await screen.findByRole('button', { name: 'Comment' })).toBeDisabled()
    expect(
      screen.getByText("You're offline, so commenting is paused until you're back."),
    ).toBeInTheDocument()
    expect(service.setReaction).not.toHaveBeenCalled()
    expect(service.addComment).not.toHaveBeenCalled()
  })

  it('pauses voting while offline', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    renderFeed([POLL_POST])
    await userEvent.click(await screen.findByRole('button', { name: 'Vote' }))
    expect(await screen.findByRole('button', { name: /Evening/ })).toBeDisabled()
    expect(screen.getByText(/You're offline, so voting is paused/)).toBeInTheDocument()
  })
})

describe('Feed: editing your own post', () => {
  const OWN = makePost({ authorId: TEST_USER.id, authorName: 'Test User', body: 'First draft' })

  async function openSheet() {
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 0' }))
    return screen.findByRole('dialog')
  }

  it('changes the text within the window, and marks the post edited', async () => {
    const { service } = renderFeed([OWN])
    const sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Edit text' }))
    const box = within(sheet).getByLabelText('Edit your text')
    await userEvent.clear(box)
    await userEvent.type(box, 'Second draft')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(service.editPost).toHaveBeenCalledWith({ postId: 'post-1', body: 'Second draft' }),
    )
    expect(await within(sheet).findByText('Second draft')).toBeInTheDocument()
    expect(within(sheet).getByText(/· edited/)).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(within(screen.getByRole('article')).getByText(/· edited/)).toBeInTheDocument()
  })

  it('offers no edit after ten minutes, on someone else’s post, or on a check-in', async () => {
    const old = new Date(Date.now() - 11 * 60_000).toISOString()
    renderFeed([
      { ...OWN, createdAt: old },
      makePost({ id: 'p2', body: 'Not mine', createdAt: new Date().toISOString() }),
      makePost({
        id: 'p3',
        kind: 'checkin',
        authorId: TEST_USER.id,
        authorName: 'Test User',
        updateCategory: null,
        body: 'Sleep 8h',
      }),
    ])
    await screen.findByText('First draft')
    for (const card of screen.getAllByRole('article')) {
      await userEvent.click(within(card).getByRole('button', { name: /Comments/ }))
      const sheet = await screen.findByRole('dialog')
      expect(within(sheet).queryByRole('button', { name: 'Edit text' })).not.toBeInTheDocument()
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    }
  })

  it('says why when the database refuses the change', async () => {
    const service = fakeFeedService({ pages: [[OWN]] })
    service.editPost.mockRejectedValue(
      new AppError('forbidden', { message: 'The 10 minutes to edit this post are over.' }),
    )
    renderFeed([OWN], { service })
    const sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Edit text' }))
    await userEvent.type(within(sheet).getByLabelText('Edit your text'), '!')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      'The 10 minutes to edit this post are over.',
    )
  })

  it('refuses empty text on a post without a photo, and sends nothing', async () => {
    const { service } = renderFeed([OWN])
    const sheet = await openSheet()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Edit text' }))
    await userEvent.clear(within(sheet).getByLabelText('Edit your text'))
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save' }))
    expect(
      await within(sheet).findByText('Add some text, or leave it as it is.'),
    ).toBeInTheDocument()
    expect(service.editPost).not.toHaveBeenCalled()
  })
})

describe('Feed: polls', () => {
  it('shows the question, a Vote button, and each option with its voters by name', async () => {
    renderFeed([POLL_POST])
    expect(await screen.findByText('Long walk: morning or evening?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Vote' }))
    const sheet = await screen.findByRole('dialog')
    const morning = within(sheet).getByRole('button', { name: /Morning/ })
    expect(morning).toHaveTextContent('1 vote')
    expect(morning).toHaveTextContent('Bob')
    expect(within(sheet).getByRole('button', { name: /Evening/ })).toHaveTextContent('0 votes')
  })

  it('votes at once, with your name, and moves the vote when you choose another option', async () => {
    const { service } = renderFeed([POLL_POST])
    await userEvent.click(await screen.findByRole('button', { name: 'Vote' }))
    const sheet = await screen.findByRole('dialog')
    await userEvent.click(within(sheet).getByRole('button', { name: /Evening/ }))
    await waitFor(() => expect(service.votePoll).toHaveBeenCalledWith({ optionId: 'o2' }))
    expect(within(sheet).getByRole('button', { name: /Evening/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(sheet).getByRole('button', { name: /Evening/ })).toHaveTextContent('You')

    await userEvent.click(within(sheet).getByRole('button', { name: /Morning/ }))
    expect(within(sheet).getByRole('button', { name: /Evening/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(within(sheet).getByRole('button', { name: /Morning/ })).toHaveTextContent('You, Bob')
  })

  it('puts the old vote back, with a message, when the vote fails', async () => {
    const service = fakeFeedService({ pages: [[POLL_POST]] })
    service.votePoll.mockRejectedValue(new AppError('network'))
    renderFeed([POLL_POST], { service })
    await userEvent.click(await screen.findByRole('button', { name: 'Vote' }))
    const sheet = await screen.findByRole('dialog')
    await userEvent.click(within(sheet).getByRole('button', { name: /Evening/ }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Couldn't save your vote, so it was undone."),
    )
    expect(within(sheet).getByRole('button', { name: /Evening/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('lets the Ghost see the votes but not vote', async () => {
    const { service } = renderFeed([POLL_POST], { access: ADMIN })
    await userEvent.click(await screen.findByRole('button', { name: 'See votes' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByRole('button', { name: /Morning/ })).toBeDisabled()
    expect(
      within(sheet).getByText('Only members can vote. You can see the votes.'),
    ).toBeInTheDocument()
    expect(service.votePoll).not.toHaveBeenCalled()
  })

  it('says See votes once you have voted', async () => {
    renderFeed([
      {
        ...POLL_POST,
        poll: [
          { id: 'o1', label: 'Morning', voters: [{ userId: TEST_USER.id, name: 'Test User' }] },
          { id: 'o2', label: 'Evening', voters: [] },
        ],
      },
    ])
    expect(await screen.findByRole('button', { name: 'See votes' })).toBeInTheDocument()
  })
})

describe('Feed: the weekly recap', () => {
  const award = (
    key: RecapAward['award'],
    value: number,
    ...winners: RecapAward['winners']
  ): RecapAward => ({ award: key, value, winners })

  const RECAP = makePost({
    id: 'recap-1',
    kind: 'recap',
    authorId: null,
    authorName: null,
    updateCategory: null,
    body: '',
    createdAt: new Date().toISOString(),
    recap: {
      week: '2026-12-21',
      awards: [
        award('most_consistent', 7, { name: 'Alice', postId: null }),
        award('most_hyped', 9, { name: 'Bob', postId: 'post-9' }),
        award('sleep_champion', 5, { name: 'Alice', postId: null }, { name: 'Bob', postId: null }),
        award('couch_mvp', 0, { name: 'Bob', postId: null }),
      ],
    },
  })

  it('shows the week and the awards, tied winners together, with no author', async () => {
    renderFeed([makePost({ id: 'p1' }), RECAP])
    const card = await screen.findByRole('article', { name: 'Weekly recap, 21 to 27 Dec' })
    expect(within(card).getByText('Most consistent')).toBeInTheDocument()
    expect(within(card).getByText('Alice and Bob')).toBeInTheDocument()
    expect(within(card).getByText(/Gave the sofa its best week\./)).toBeInTheDocument()
    expect(within(card).getByText('5 nights.', { exact: false })).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'See the post' })).toHaveAttribute(
      'href',
      '/post/post-9',
    )
    expect(within(card).getByRole('link', { name: 'See the week in full' })).toHaveAttribute(
      'href',
      '#leaderboard-heading',
    )
    // It belongs to the group: no member's name as its author, and nothing about body metrics.
    expect(card).not.toHaveTextContent(/former member|weight|waist|body fat|photo/i)
  })

  it('keeps a recent recap at the top, above newer posts', async () => {
    renderFeed([makePost({ id: 'p1', body: 'Newest post' }), RECAP])
    await screen.findByText('Newest post')
    const [first] = screen.getAllByRole('article')
    expect(first).toHaveAccessibleName('Weekly recap, 21 to 27 Dec')
  })

  it('can be reacted to and commented on like any post, and only the Ghost can delete it', async () => {
    renderFeed([RECAP])
    expect(await screen.findByRole('button', { name: 'React to this post' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Comments, 0' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByLabelText('Add a comment')).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: 'Delete post' })).not.toBeInTheDocument()
  })

  it('lets the Ghost delete it', async () => {
    const { service } = renderFeed([RECAP], { access: ADMIN })
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 0' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete post' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(service.deletePost).toHaveBeenCalledWith({ postId: 'recap-1' }))
  })

  it('says so when nobody stood out', async () => {
    renderFeed([{ ...RECAP, recap: { week: '2026-12-21', awards: [] } }])
    expect(await screen.findByText('Nobody stood out this week.')).toBeInTheDocument()
  })
})

describe('Feed: comments', () => {
  const MINE = {
    id: 'c-mine',
    authorId: TEST_USER.id,
    authorName: 'Test User',
    body: 'My comment',
    createdAt: '2026-12-15T10:00:00Z',
  }
  const BOBS = {
    id: 'c-bob',
    authorId: 'author-2',
    authorName: 'Bob',
    body: 'Bob’s comment',
    createdAt: '2026-12-15T11:00:00Z',
  }

  it('lets you delete your own comment, after asking, and takes it off the count', async () => {
    const service = fakeFeedService({
      pages: [[makePost({ commentCount: 2 })]],
      comments: [MINE, BOBS],
    })
    renderFeed([], { service })
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 2' }))
    const sheet = await screen.findByRole('dialog')
    // Not Bob's.
    expect(
      within(sheet).queryByRole('button', { name: 'Delete comment by Bob' }),
    ).not.toBeInTheDocument()
    await userEvent.click(
      await within(sheet).findByRole('button', { name: 'Delete comment by Test User' }),
    )
    expect(service.deleteComment).not.toHaveBeenCalled()
    await userEvent.click(within(sheet).getByRole('button', { name: 'Confirm delete comment' }))
    await waitFor(() => expect(service.deleteComment).toHaveBeenCalledWith({ commentId: 'c-mine' }))
    await waitFor(() => expect(within(sheet).queryByText('My comment')).not.toBeInTheDocument())
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: 'Comments, 1' })).toBeInTheDocument()
  })

  it('lets the Ghost delete any comment, but not write one', async () => {
    const service = fakeFeedService({ pages: [[makePost({ commentCount: 1 })]], comments: [BOBS] })
    renderFeed([], { service, access: ADMIN })
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 1' }))
    const sheet = await screen.findByRole('dialog')
    await userEvent.click(
      await within(sheet).findByRole('button', { name: 'Delete comment by Bob' }),
    )
    await userEvent.click(within(sheet).getByRole('button', { name: 'Confirm delete comment' }))
    await waitFor(() => expect(service.deleteComment).toHaveBeenCalledWith({ commentId: 'c-bob' }))
    expect(within(sheet).queryByLabelText('Add a comment')).not.toBeInTheDocument()
  })

  it('adds one to the count and reads only that thread after a comment', async () => {
    const service = fakeFeedService({ pages: [[makePost()]], comments: [] })
    renderFeed([], { service })
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 0' }))
    await userEvent.type(await screen.findByLabelText('Add a comment'), 'Nice')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    await waitFor(() => expect(service.addComment).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(service.listComments).toHaveBeenCalledTimes(2))
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('button', { name: 'Comments, 1' })).toBeInTheDocument()
    // The feed itself was not read again.
    expect(service.listPosts).toHaveBeenCalledTimes(1)
  })
})

describe('Feed: mentions', () => {
  async function openBox() {
    const service = fakeFeedService({ pages: [[makePost()]] })
    renderFeed([], { service })
    await userEvent.click(await screen.findByRole('button', { name: 'Comments, 0' }))
    return { service, box: await screen.findByLabelText('Add a comment') }
  }

  it('opens a list of members when you type @, never offering yourself, display names only', async () => {
    const { box } = await openBox()
    await userEvent.type(box, 'Well done @')
    const list = await screen.findByRole('listbox', { name: 'Members to mention' })
    expect(
      within(list)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Alice', 'Bob', 'Asha Rao'])
    expect(list).not.toHaveTextContent(/@|example/)
  })

  it('narrows as you type, and inserts @Name and sends the member’s id', async () => {
    const { service, box } = await openBox()
    await userEvent.type(box, 'Great @as')
    await userEvent.click(await screen.findByRole('option', { name: 'Asha Rao' }))
    expect(box).toHaveValue('Great @Asha Rao ')
    await userEvent.type(box, 'well done')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    await waitFor(() =>
      expect(service.addComment).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        postId: 'post-1',
        body: 'Great @Asha Rao well done',
        mentionIds: ['author-3'],
      }),
    )
  })

  it('picks with the keyboard, and Escape closes only the list', async () => {
    const { box } = await openBox()
    await userEvent.type(box, '@')
    await screen.findByRole('listbox')
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(box).toHaveValue('@Bob ')
    await userEvent.type(box, '@')
    await screen.findByRole('listbox')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    // The sheet is still open.
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('sends no id for a name that was deleted after picking', async () => {
    const { service, box } = await openBox()
    await userEvent.type(box, '@bo')
    await userEvent.click(await screen.findByRole('option', { name: 'Bob' }))
    await userEvent.clear(box)
    await userEvent.type(box, 'never mind')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    await waitFor(() =>
      expect(service.addComment).toHaveBeenCalledWith(
        expect.objectContaining({ body: 'never mind', mentionIds: [] }),
      ),
    )
  })

  it('grows with the text, up to a limit', async () => {
    const { box } = await openBox()
    const height = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
    height.mockReturnValue(90)
    await userEvent.type(box, 'a')
    expect(box).toHaveStyle({ height: '90px' })
    height.mockReturnValue(5000)
    await userEvent.type(box, 'b')
    expect(box.style.height).not.toBe('5000px')
  })

  it('does not open the list for an @ inside a word', async () => {
    const { box } = await openBox()
    await userEvent.type(box, 'mail me at a@b')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})

describe('Feed: filters and search', () => {
  it('searches the database for the words, after a pause in typing, and shows what it found', async () => {
    const service = fakeFeedService({ pages: [[makePost()]] })
    service.listPosts.mockImplementation(({ filters }) =>
      Promise.resolve({
        posts:
          filters.search === 'marathon'
            ? [makePost({ id: 'found', body: 'Marathon plans' })]
            : [makePost()],
        hasMore: false,
      }),
    )
    renderFeed([], { service })
    await screen.findByText('Ran five kilometres before work')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search posts' }), 'marathon')
    expect(await screen.findByText('Marathon plans')).toBeInTheDocument()
    expect(service.listPosts).toHaveBeenLastCalledWith(withFilters({ search: 'marathon' }))
    // One request for the whole word, not one per letter.
    expect(
      service.listPosts.mock.calls.filter(([input]) => input.filters.search !== ''),
    ).toHaveLength(1)
  })

  it('filters by category and by member, and clears both', async () => {
    const service = fakeFeedService({ pages: [[makePost()]] })
    renderFeed([], { service })
    await screen.findByText('Ran five kilometres before work')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'update:workout')
    await userEvent.selectOptions(await screen.findByLabelText('Member'), 'author-2')
    await waitFor(() =>
      expect(service.listPosts).toHaveBeenLastCalledWith(
        expect.objectContaining({
          filters: {
            category: { type: 'update', category: 'workout' },
            authorId: 'author-2',
            search: '',
          },
        }),
      ),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() =>
      expect(service.listPosts).toHaveBeenLastCalledWith(
        expect.objectContaining({ filters: { category: null, authorId: null, search: '' } }),
      ),
    )
  })

  it('shows personal bests with one tap, and says so with aria-pressed', async () => {
    const service = fakeFeedService({ pages: [[makePost()]] })
    renderFeed([], { service })
    const button = await screen.findByRole('button', { name: 'Personal bests' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    await waitFor(() =>
      expect(service.listPosts).toHaveBeenLastCalledWith(
        withFilters({ category: { type: 'update', category: 'personal_best' } }),
      ),
    )
    expect(screen.getByRole('button', { name: 'Personal bests' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('says nothing matches, with a way back, when a filter finds no posts', async () => {
    const service = fakeFeedService({ pages: [[makePost()]] })
    service.listPosts.mockImplementation(({ filters }) =>
      Promise.resolve({ posts: filters.authorId ? [] : [makePost()], hasMore: false }),
    )
    renderFeed([], { service })
    await screen.findByText('Ran five kilometres before work')
    await userEvent.selectOptions(await screen.findByLabelText('Member'), 'author-2')
    expect(await screen.findByText('Nothing matches')).toBeInTheDocument()
    await userEvent.click(
      within(screen.getByText('Nothing matches').closest('div')!).getByRole('button', {
        name: 'Clear filters',
      }),
    )
    expect(await screen.findByText('Ran five kilometres before work')).toBeInTheDocument()
  })
})

describe('Feed: a long text card', () => {
  it('shows a "more" cue only when the text is cut off at two lines', async () => {
    const scrollHeight = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
    const clientHeight = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get')
    scrollHeight.mockImplementation(function (this: HTMLElement) {
      return this.textContent?.startsWith('Long') ? 120 : 40
    })
    clientHeight.mockReturnValue(60)
    renderFeed([
      makePost({ id: 'long', body: 'Long text that goes on and on and on' }),
      makePost({ id: 'short', body: 'Short' }),
    ])
    await screen.findByText('Short')
    const long = screen.getByRole('button', { name: /Long text that goes on/ })
    const short = screen.getByRole('button', { name: /: Short$/ })
    expect(within(long).getByText('more')).toBeInTheDocument()
    expect(within(short).queryByText('more')).not.toBeInTheDocument()
    fireEvent.click(long)
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })
})
