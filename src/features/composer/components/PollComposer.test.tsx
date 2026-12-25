import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeComposerService } from '@/test/fake-composer-service'
import { renderUpdatePage } from '../test-render'

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

beforeEach(() => toast.mockClear())
afterEach(() => vi.restoreAllMocks())

const question = () => screen.findByLabelText('Question')
const option = (n: number) => screen.getByLabelText(`Option ${n}`)
const share = () => screen.getByRole('button', { name: 'Share poll' })

describe('Composer: Poll mode', () => {
  it('opens from the Poll tab, with a question and two empty options', async () => {
    renderUpdatePage()
    await userEvent.click(await screen.findByRole('tab', { name: 'Poll' }))
    await question()
    expect(screen.getByTestId('search')).toHaveTextContent('?mode=poll')
    expect(option(1)).toHaveValue('')
    expect(option(2)).toHaveValue('')
    expect(screen.queryByLabelText('Option 3')).not.toBeInTheDocument()
    expect(screen.getByText(/Visible to the circle\. Votes show names\./)).toBeInTheDocument()
  })

  it('adds options up to four, and removes down to two', async () => {
    renderUpdatePage({ entry: '/update?mode=poll' })
    await question()
    const add = () => screen.queryByRole('button', { name: 'Add an option' })
    await userEvent.click(add()!)
    await userEvent.click(add()!)
    expect(option(4)).toBeInTheDocument()
    expect(add()).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove option 4' }))
    await userEvent.click(screen.getByRole('button', { name: 'Remove option 3' }))
    expect(screen.queryByRole('button', { name: /Remove option/ })).not.toBeInTheDocument()
    expect(add()).toBeInTheDocument()
  })

  it('shares the trimmed question and the filled options, then clears and confirms', async () => {
    const service = fakeComposerService()
    renderUpdatePage({ entry: '/update?mode=poll', service })
    await userEvent.type(await question(), '  Long walk: morning or evening?  ')
    await userEvent.type(option(1), 'Morning')
    await userEvent.type(option(2), ' Evening ')
    await userEvent.click(screen.getByRole('button', { name: 'Add an option' }))
    await userEvent.click(share())
    await waitFor(() =>
      expect(service.createPoll).toHaveBeenCalledWith({
        question: 'Long walk: morning or evening?',
        options: ['Morning', 'Evening'],
      }),
    )
    expect(toast).toHaveBeenCalledWith('Your poll is now in the circle.')
    expect(await screen.findByRole('link', { name: 'See it in the feed' })).toHaveAttribute(
      'href',
      '/home',
    )
    expect(await question()).toHaveValue('')
    expect(screen.queryByLabelText('Option 3')).not.toBeInTheDocument()
  })

  it('says what is wrong, by field, and sends nothing', async () => {
    const service = fakeComposerService()
    renderUpdatePage({ entry: '/update?mode=poll', service })
    await question()
    await userEvent.click(share())
    expect(await screen.findByText('Write a question.')).toBeInTheDocument()
    expect(screen.getByText('Add at least 2 options.')).toBeInTheDocument()

    await userEvent.type(await question(), 'Pick one')
    await userEvent.type(option(1), 'Same')
    await userEvent.type(option(2), 'same')
    await userEvent.click(share())
    expect(await screen.findByText('Each option needs to be different.')).toBeInTheDocument()
    expect(service.createPoll).not.toHaveBeenCalled()
  })

  it('shows a safe message, and keeps what was typed, when sharing fails', async () => {
    const service = fakeComposerService()
    service.createPoll.mockRejectedValue(new AppError('network'))
    renderUpdatePage({ entry: '/update?mode=poll', service })
    await userEvent.type(await question(), 'Pick one')
    await userEvent.type(option(1), 'A')
    await userEvent.type(option(2), 'B')
    await userEvent.click(share())
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't reach the server/i)
    expect(await question()).toHaveValue('Pick one')
  })

  it('pauses sharing while offline, and says why', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    renderUpdatePage({ entry: '/update?mode=poll' })
    await question()
    expect(share()).toBeDisabled()
    expect(
      screen.getByText("You're offline, so posting is paused until you're back."),
    ).toBeInTheDocument()
  })

  it('is not offered to the Ghost, who cannot post', async () => {
    const { ADMIN } = await import('../test-render')
    renderUpdatePage({ entry: '/update?mode=poll', access: ADMIN })
    expect(await screen.findByText('Only members can post')).toBeInTheDocument()
    expect(within(document.body).queryByRole('tab', { name: 'Poll' })).not.toBeInTheDocument()
  })
})
