import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { fakeComposerService } from '@/test/fake-composer-service'
import { PHOTO_PICK_MAX_BYTES } from '../photo'
import { renderUpdatePage, stubObjectUrls, TEST_USER } from '../test-render'

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const jpeg = () => new File(['pixels'], 'meal.jpg', { type: 'image/jpeg' })

/** Picks a file the way the browser does, without the picker's own filtering. */
function choosePhoto(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')
  if (!input) throw new Error('no file input')
  fireEvent.change(input, { target: { files: [file] } })
}

/** The post form, by its name. The preview card repeats some words (the audience), so scope to this. */
const form = () => screen.getByRole('form', { name: /^Share/ })
const body = () => screen.findByLabelText('What happened?')
const share = () => screen.getByRole('button', { name: 'Share update' })

describe('Composer: Update mode', () => {
  let urls: ReturnType<typeof stubObjectUrls>
  beforeEach(() => {
    toast.mockClear()
    urls = stubObjectUrls()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('has the fields in order: what happened, category, optional photo, audience, share', async () => {
    renderUpdatePage()
    const text = await body()
    const category = screen.getByLabelText('Category')
    const photo = screen.getByLabelText('Photo (optional)')
    const audience = within(form()).getByText('Visible to the circle', { exact: false })
    const button = share()
    const after = (a: Node, b: Node) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
    expect(after(text, category)).toBe(true)
    expect(after(category, photo)).toBe(true)
    expect(after(photo, audience)).toBe(true)
    expect(after(audience, button)).toBe(true)
  })

  it('says photos are cropped in the feed but open fullscreen at their original size', async () => {
    renderUpdatePage()
    await body()
    expect(
      screen.getByText(
        'Photos are cropped in the feed but open fullscreen at their original size.',
      ),
    ).toBeInTheDocument()
  })

  it('shows the audience as a quiet line, not a control', async () => {
    renderUpdatePage()
    await body()
    expect(within(form()).getByText('Visible to the circle', { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: /audience/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('lists only the update categories, and no group challenge', async () => {
    renderUpdatePage()
    const options = within(await screen.findByLabelText('Category'))
      .getAllByRole('option')
      .map((option) => option.textContent)
    expect(options).toEqual([
      'Choose a category',
      'General update',
      'Workout',
      'Walking / steps',
      'Meal / nutrition',
      'Personal best',
    ])
    expect(document.body).not.toHaveTextContent(/challenge/i)
  })

  it('posts text only: a photo is not needed', async () => {
    const { service } = renderUpdatePage()
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'workout')
    await userEvent.type(await body(), 'Ran 5 km')
    await userEvent.click(share())
    await waitFor(() =>
      expect(service.createPost).toHaveBeenCalledWith({
        kind: 'update',
        authorId: TEST_USER.id,
        updateCategory: 'workout',
        body: 'Ran 5 km',
        photo: null,
      }),
    )
  })

  it('also allows a photo with no text', async () => {
    const { service } = renderUpdatePage()
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'meal')
    choosePhoto(jpeg())
    await userEvent.click(share())
    await waitFor(() => expect(service.createPost).toHaveBeenCalledTimes(1))
    expect(service.createPost.mock.calls[0]?.[0]).toMatchObject({ kind: 'update', body: '' })
  })

  it('asks for text or a photo before an Update can be shared', async () => {
    const { service } = renderUpdatePage()
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'workout')
    await userEvent.click(share())
    expect(await screen.findByText('Add some text or a photo.')).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('asks for a category before sharing', async () => {
    const { service } = renderUpdatePage()
    await userEvent.type(await body(), 'Walked')
    await userEvent.click(share())
    expect(await screen.findByText('Choose a category.')).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('rejects a photo that is not JPEG, PNG or WebP before anything is uploaded', async () => {
    const { service } = renderUpdatePage()
    await screen.findByLabelText('Photo (optional)')
    choosePhoto(new File(['gif'], 'loop.gif', { type: 'image/gif' }))
    expect(await screen.findByText('Use a JPEG, PNG or WebP photo.')).toBeInTheDocument()
    expect(screen.getByLabelText('Photo (optional)')).toHaveAttribute('aria-invalid', 'true')
    // A rejected photo is reported, never previewed.
    expect(urls.create).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('What happened?'), 'Walked')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'walking')
    await userEvent.click(share())
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('rejects a photo over 25 MB', async () => {
    const { service } = renderUpdatePage()
    await screen.findByLabelText('Photo (optional)')
    choosePhoto(
      new File([new Uint8Array(PHOTO_PICK_MAX_BYTES + 1)], 'big.jpg', { type: 'image/jpeg' }),
    )
    expect(
      await screen.findByText('That photo is over 25 MB. Choose a smaller one.'),
    ).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('shows a thumbnail and the size, never the file name, and lets the photo be removed', async () => {
    renderUpdatePage()
    await screen.findByLabelText('Photo (optional)')
    choosePhoto(jpeg())
    expect(await screen.findByText(/Photo selected, 0\.0 MB\./)).toBeInTheDocument()
    expect(screen.getByAltText('Your chosen photo')).toHaveAttribute('src', 'blob:preview-1')
    expect(document.body).not.toHaveTextContent('meal.jpg')

    await userEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(screen.queryByAltText('Your chosen photo')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove photo' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Photo (optional)')).toHaveFocus()
    expect(urls.revoke).toHaveBeenCalledWith('blob:preview-1')
  })

  it('has a labelled preview that follows what is typed, and starts with a gentle placeholder', async () => {
    renderUpdatePage()
    const preview = await screen.findByRole('region', { name: 'Preview' })
    expect(within(preview).getByText('Your update will look like this.')).toBeInTheDocument()
    expect(within(preview).getByText(/only a preview and has not been shared/i)).toBeInTheDocument()

    await userEvent.type(await body(), 'Stairs, twice')
    expect(within(preview).getByText('Stairs, twice')).toBeInTheDocument()
    expect(within(preview).queryByText('Your update will look like this.')).not.toBeInTheDocument()
    expect(within(preview).getByText(TEST_USER.displayName ?? '', { exact: false })).toBeVisible()
  })

  it('keeps the preview out of the tab order and away from assistive technology', async () => {
    renderUpdatePage()
    const preview = await screen.findByRole('region', { name: 'Preview' })
    const card = preview.querySelector('[inert]')
    expect(card).toHaveAttribute('aria-hidden', 'true')
  })

  it('previews the chosen photo and releases its URL when the photo is replaced', async () => {
    renderUpdatePage()
    await screen.findByLabelText('Photo (optional)')
    choosePhoto(jpeg())
    await screen.findByAltText('Your chosen photo')
    choosePhoto(new File(['more'], 'other.png', { type: 'image/png' }))
    await waitFor(() => expect(urls.revoke).toHaveBeenCalledWith('blob:preview-1'))
    expect(urls.create).toHaveBeenCalledTimes(2)
  })

  it('on success: toasts, announces, links to the feed, and resets the form', async () => {
    renderUpdatePage()
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'workout')
    await userEvent.type(await body(), 'Ran 5 km')
    choosePhoto(jpeg())
    await userEvent.click(share())
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Your update is now in the circle.'))
    const status = await within(form()).findByRole('status')
    expect(status).toHaveTextContent('Your update is now in the circle.')
    expect(within(status).getByRole('link', { name: 'See it in the feed' })).toHaveAttribute(
      'href',
      '/home',
    )
    expect(screen.getByLabelText('What happened?')).toHaveValue('')
    expect(screen.getByLabelText('Category')).toHaveValue('')
    expect(screen.queryByAltText('Your chosen photo')).not.toBeInTheDocument()
    expect(urls.revoke).toHaveBeenCalled()
  })

  it('does not post twice when the button is pressed twice', async () => {
    const service = fakeComposerService()
    let release: () => void = () => undefined
    service.createPost.mockImplementation(() => new Promise<void>((resolve) => (release = resolve)))
    renderUpdatePage({ service })
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'general')
    await userEvent.type(await body(), 'Hi')
    await userEvent.dblClick(share())
    expect(service.createPost).toHaveBeenCalledTimes(1)
    release()
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
  })

  it('shows a safe message when posting fails, never the server text, and keeps the text', async () => {
    const service = fakeComposerService()
    service.createPost.mockRejectedValue(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderUpdatePage({ service })
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'general')
    await userEvent.type(await body(), 'Hi')
    await userEvent.click(share())
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
    expect(screen.getByLabelText('What happened?')).toHaveValue('Hi')
    expect(toast).not.toHaveBeenCalled()
  })
})

describe('Composer: Showing Off mode', () => {
  beforeEach(() => {
    toast.mockClear()
    stubObjectUrls()
  })
  afterEach(() => vi.unstubAllGlobals())

  const entry = '/update?mode=showing-off'
  const shareToCircle = () => screen.getByRole('button', { name: 'Share to the circle' })

  it('says peer feedback is voluntary and attributed', async () => {
    renderUpdatePage({ entry })
    expect(
      await screen.findByText('Peers can rate this, by name, if they want to.', { exact: false }),
    ).toBeInTheDocument()
    expect(within(form()).getByText('Visible to the circle', { exact: false })).toBeInTheDocument()
  })

  it('asks for a photo (required), a category and an optional caption, with the Showing Off categories', async () => {
    renderUpdatePage({ entry })
    expect(await screen.findByLabelText('Photo (required)')).toBeInTheDocument()
    expect(screen.getByLabelText('Caption (optional)')).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('Category')).getByRole('option', { name: 'Face & Skin' }),
    ).toBeInTheDocument()
  })

  it('needs a photo, and says so on the photo field', async () => {
    const { service } = renderUpdatePage({ entry })
    await userEvent.click(await shareToCircle_())
    expect(await screen.findByText('Showing Off posts need a photo.')).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  async function shareToCircle_() {
    await screen.findByLabelText('Photo (required)')
    return shareToCircle()
  }

  it('posts with its photo and an optional caption, then toasts that peer review is open', async () => {
    const { service } = renderUpdatePage({ entry })
    await screen.findByLabelText('Photo (required)')
    choosePhoto(jpeg())
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'hair')
    await userEvent.type(screen.getByLabelText('Caption (optional)'), 'New cut')
    await userEvent.click(shareToCircle())
    await waitFor(() => expect(service.createPost).toHaveBeenCalledTimes(1))
    const [post] = service.createPost.mock.calls[0] ?? []
    expect(post).toMatchObject({
      kind: 'showing_off',
      authorId: TEST_USER.id,
      showingOffCategory: 'hair',
      body: 'New cut',
    })
    expect(post?.kind === 'showing_off' && post.photo).toBeInstanceOf(File)
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Peer review is open.'))
    expect(within(form()).getByRole('status')).toHaveTextContent('Peer review is open.')
  })

  it('shows the photo upload message as it is', async () => {
    const service = fakeComposerService()
    service.createPost.mockRejectedValue(
      new AppError('unknown', { message: "The photo couldn't be uploaded. Try again." }),
    )
    renderUpdatePage({ entry, service })
    await screen.findByLabelText('Photo (required)')
    choosePhoto(jpeg())
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'outfit')
    await userEvent.click(shareToCircle())
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "The photo couldn't be uploaded. Try again.",
    )
  })
})
