import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ADMIN, renderUpdatePage, stubObjectUrls } from '../test-render'

vi.mock('sonner', () => ({ toast: vi.fn() }))

const search = () => screen.getByTestId('search').textContent
const tab = (name: string) => screen.findByRole('tab', { name })

describe('UpdatePage modes', () => {
  beforeEach(() => void stubObjectUrls())
  afterEach(() => vi.unstubAllGlobals())

  it('offers Update, Showing Off and Metrics as tabs, and starts on Update', async () => {
    renderUpdatePage()
    expect(await screen.findByRole('tablist', { name: 'What to leave' })).toBeInTheDocument()
    expect(await tab('Update')).toHaveAttribute('aria-selected', 'true')
    expect(await tab('Showing Off')).toHaveAttribute('aria-selected', 'false')
    expect(await tab('Metrics')).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByLabelText('What happened?')).toBeInTheDocument()
  })

  it.each([
    ['/update?mode=update', 'Update'],
    ['/update?mode=showing-off', 'Showing Off'],
    ['/update?mode=metrics', 'Metrics'],
  ])('opens %s on the %s tab', async (entry, name) => {
    renderUpdatePage({ entry })
    expect(await tab(name)).toHaveAttribute('aria-selected', 'true')
  })

  it.each(['/update?mode=nonsense', '/update?mode=', '/update'])(
    'falls back to Update for %s',
    async (entry) => {
      renderUpdatePage({ entry })
      expect(await tab('Update')).toHaveAttribute('aria-selected', 'true')
    },
  )

  it('writes the mode to the URL when a tab is chosen', async () => {
    renderUpdatePage()
    await userEvent.click(await tab('Showing Off'))
    expect(search()).toBe('?mode=showing-off')
    expect(await screen.findByLabelText('Photo (required)')).toBeInTheDocument()
    await userEvent.click(await tab('Metrics'))
    expect(search()).toBe('?mode=metrics')
    expect(await screen.findByText(/Only you can see these/)).toBeInTheDocument()
  })

  it('replaces the history entry instead of adding one', async () => {
    renderUpdatePage()
    const back = vi.spyOn(window.history, 'pushState')
    await userEvent.click(await tab('Metrics'))
    expect(back).not.toHaveBeenCalled()
    back.mockRestore()
  })

  it('names the panel after the selected tab, and only the selected tab points at it', async () => {
    renderUpdatePage({ entry: '/update?mode=showing-off' })
    const selected = await tab('Showing Off')
    const panel = screen.getByRole('tabpanel')
    expect(panel).toHaveAccessibleName('Showing Off')
    expect(selected).toHaveAttribute('aria-controls', panel.id)
    expect(await tab('Update')).not.toHaveAttribute('aria-controls')
  })

  it('keeps one tab in the tab order and moves with the arrow keys, Home and End', async () => {
    renderUpdatePage()
    const update = await tab('Update')
    expect(update).toHaveAttribute('tabindex', '0')
    expect(await tab('Metrics')).toHaveAttribute('tabindex', '-1')

    update.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(await tab('Showing Off')).toHaveFocus()
    expect(await tab('Showing Off')).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{End}')
    expect(await tab('Metrics')).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(await tab('Update')).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(await tab('Metrics')).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(await tab('Update')).toHaveFocus()
    expect(search()).toBe('?mode=update')
  })

  it('keeps what was typed when switching between Update and Showing Off', async () => {
    renderUpdatePage()
    await userEvent.type(await screen.findByLabelText('What happened?'), 'Walked home')
    await userEvent.click(await tab('Showing Off'))
    await userEvent.click(await tab('Update'))
    expect(await screen.findByLabelText('What happened?')).toHaveValue('Walked home')
  })

  it('labels the preview in Showing Off mode too', async () => {
    renderUpdatePage({ entry: '/update?mode=showing-off' })
    const preview = await screen.findByRole('region', { name: 'Preview' })
    expect(
      within(preview).getByText('Your photo and caption will look like this.'),
    ).toBeInTheDocument()
  })

  it('has no preview in Metrics mode', async () => {
    renderUpdatePage({ entry: '/update?mode=metrics' })
    await screen.findByText(/Only you can see these/)
    expect(screen.queryByRole('region', { name: 'Preview' })).not.toBeInTheDocument()
  })
})

describe('UpdatePage access', () => {
  it('tells a non-member they cannot post, and shows no tabs or form', async () => {
    const { service } = renderUpdatePage({ access: ADMIN })
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Only members can post' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Share update' })).not.toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('shows a neutral notice and calls nothing when Supabase is not configured', async () => {
    const { service } = renderUpdatePage({ isConfigured: false })
    expect(await screen.findByText("Posting isn't available")).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })
})
