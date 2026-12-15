import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeRatingsService } from '@/test/fake-ratings-service'
import { TestProviders } from '@/test/TestProviders'
import { RATING_DISCLAIMER } from '../labels'
import type { PostRatingSummary } from '../types'
import { RatingPanel } from './RatingPanel'

const POST_ID = 'post-1'
const AUTHOR_ID = 'author-1'
const GHOST_ID = 'ghost-1'

const SUMMARY: PostRatingSummary = {
  postId: POST_ID,
  ratedCount: 2,
  memberCount: 3,
  averages: { faceSkin: 3, hair: 4, presentation: 4.5 },
  overall: 3.8,
  mine: null,
  raters: [
    { displayName: 'Bob', faceSkin: 4, hair: 3, presentation: 5 },
    { displayName: 'Cara', faceSkin: 2, hair: 5, presentation: 4 },
  ],
}

type Options = {
  summary?: PostRatingSummary
  userId?: string | null
  authorId?: string
  canRate?: boolean
}

function renderPanel(
  service = fakeRatingsService({ summaries: { [POST_ID]: SUMMARY } }),
  { summary, userId = TEST_USER.id, authorId = AUTHOR_ID, canRate = true }: Options = {},
) {
  const withSummary = summary ? fakeRatingsService({ summaries: { [POST_ID]: summary } }) : service
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      ratingsService={withSummary}
    >
      <RatingPanel postId={POST_ID} authorId={authorId} userId={userId} canRate={canRate} />
    </TestProviders>,
  )
  return { service: withSummary }
}

describe('RatingPanel', () => {
  it('shows the averages out of 5, the overall, the count and each rater by name', async () => {
    renderPanel()
    expect(await screen.findByRole('heading', { name: 'Ratings' })).toBeInTheDocument()
    expect(screen.getByText('3.0 out of 5')).toBeInTheDocument()
    expect(screen.getByText('4.0 out of 5')).toBeInTheDocument()
    expect(screen.getByText('4.5 out of 5')).toBeInTheDocument()
    expect(screen.getByText('3.8 out of 5')).toBeInTheDocument()
    expect(screen.getByText('2 of 3 members rated this')).toBeInTheDocument()
    expect(screen.getByText('Rated by Bob: 4 / 3 / 5')).toBeInTheDocument()
    expect(screen.getByText('Rated by Cara: 2 / 5 / 4')).toBeInTheDocument()
  })

  it('shows the disclaimer, in every view', async () => {
    renderPanel()
    expect(await screen.findByText(RATING_DISCLAIMER)).toBeInTheDocument()
    expect(RATING_DISCLAIMER).toBe('Scores are subjective impressions, not objective measurements.')
  })

  it('gives a member five buttons per category, each at least 44 pixels, with clear names', async () => {
    renderPanel()
    await screen.findByRole('heading', { name: 'Ratings' })
    for (const label of ['Face & Skin', 'Hair', 'Presentation']) {
      const group = screen.getByRole('group', { name: label })
      const buttons = within(group).getAllByRole('button')
      expect(buttons).toHaveLength(5)
      for (const button of buttons) expect(button).toHaveClass('min-h-11', 'min-w-11')
    }
    expect(screen.getByRole('button', { name: 'Hair: 4 out of 5' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Face & Skin: 1 out of 5' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save rating' })).toBeDisabled()
  })

  it('saves a rating only once all three categories have a score', async () => {
    const { service } = renderPanel()
    await screen.findByRole('heading', { name: 'Ratings' })
    await userEvent.click(screen.getByRole('button', { name: 'Face & Skin: 2 out of 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Hair: 4 out of 5' }))
    expect(screen.getByRole('button', { name: 'Save rating' })).toBeDisabled()
    expect(screen.getByText('Choose a score for each category to save.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Presentation: 5 out of 5' }))
    expect(screen.getByRole('button', { name: 'Save rating' })).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'Save rating' }))

    await waitFor(() =>
      expect(service.ratePost).toHaveBeenCalledWith({
        postId: POST_ID,
        scores: { faceSkin: 2, hair: 4, presentation: 5 },
      }),
    )
    expect(await screen.findByText('Rating saved.')).toBeInTheDocument()
  })

  it('shows your own saved scores as pressed, and lets you change them', async () => {
    const { service } = renderPanel(undefined, {
      summary: { ...SUMMARY, mine: { faceSkin: 1, hair: 1, presentation: 1 } },
    })
    expect(await screen.findByRole('button', { name: 'Hair: 1 out of 5' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'Hair: 2 out of 5' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Face & Skin: 5 out of 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save rating' }))
    await waitFor(() =>
      expect(service.ratePost).toHaveBeenCalledWith({
        postId: POST_ID,
        scores: { faceSkin: 5, hair: 1, presentation: 1 },
      }),
    )
  })

  it("tells the author they can't rate their own post, and shows no controls", async () => {
    renderPanel(undefined, { userId: TEST_USER.id, authorId: TEST_USER.id })
    expect(await screen.findByText("You can't rate your own post")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /out of 5/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save rating' })).not.toBeInTheDocument()
    // The author still sees the averages and who rated.
    expect(screen.getByText('Rated by Bob: 4 / 3 / 5')).toBeInTheDocument()
    expect(screen.getByText('3.8 out of 5')).toBeInTheDocument()
  })

  it('shows the Ghost the ratings read only, with no controls', async () => {
    renderPanel(undefined, { userId: GHOST_ID, canRate: false })
    expect(await screen.findByText('Rated by Cara: 2 / 5 / 4')).toBeInTheDocument()
    expect(
      screen.getByText('Only members can rate. You can read the ratings here.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /out of 5/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save rating' })).not.toBeInTheDocument()
  })

  it('says nobody has rated yet and shows no invented numbers', async () => {
    renderPanel(undefined, {
      summary: {
        ...SUMMARY,
        ratedCount: 0,
        averages: { faceSkin: null, hair: null, presentation: null },
        overall: null,
        raters: [],
      },
    })
    expect(await screen.findByText('Nobody has rated this yet.')).toBeInTheDocument()
    expect(screen.getAllByText('Not rated yet')).toHaveLength(4)
    expect(screen.getByText('0 of 3 members rated this')).toBeInTheDocument()
  })

  it('never shows an email address', async () => {
    renderPanel()
    await screen.findByText('Rated by Bob: 4 / 3 / 5')
    expect(document.body).not.toHaveTextContent(/@/)
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })

  it('shows a safe message when a rating fails, never the server text', async () => {
    const service = fakeRatingsService({ summaries: { [POST_ID]: SUMMARY } })
    service.ratePost.mockRejectedValueOnce(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderPanel(service)
    await screen.findByRole('heading', { name: 'Ratings' })
    await userEvent.click(screen.getByRole('button', { name: 'Face & Skin: 2 out of 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Hair: 4 out of 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Presentation: 5 out of 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save rating' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
  })

  it('shows a safe message, with a retry, when the ratings cannot be read', async () => {
    const service = fakeRatingsService({ summaries: { [POST_ID]: SUMMARY } })
    service.getSummary.mockRejectedValueOnce(
      new AppError('forbidden', { cause: new Error('permission denied for function') }),
    )
    renderPanel(service)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("You don't have access to that.")
    expect(alert).not.toHaveTextContent(/permission|function/)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Rated by Bob: 4 / 3 / 5')).toBeInTheDocument()
  })

  it('shows nothing for a post that is not a Showing Off post', async () => {
    const service = fakeRatingsService()
    service.getSummary.mockResolvedValueOnce(null)
    renderPanel(service)
    await waitFor(() => expect(service.getSummary).toHaveBeenCalled())
    expect(screen.queryByRole('heading', { name: 'Ratings' })).not.toBeInTheDocument()
  })
})
