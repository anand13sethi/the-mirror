import { QueryClient } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { fakeComposerService } from '@/test/fake-composer-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'
import { PHOTO_MAX_BYTES } from '../photo'
import { Composer } from './Composer'

const jpeg = () => new File(['pixels'], 'meal.jpg', { type: 'image/jpeg' })

type Options = {
  access?: typeof MEMBER
  isConfigured?: boolean
  service?: ReturnType<typeof fakeComposerService>
}

function renderComposer({
  access = MEMBER,
  isConfigured = true,
  service = fakeComposerService(),
}: Options = {}) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      isConfigured={isConfigured}
      accessService={fakeAccessService(access)}
      composerService={service}
    >
      <Composer />
    </TestProviders>,
  )
  return { service }
}

/** Picks a file the way the browser does, without the picker's own filtering. */
function choosePhoto(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')
  if (!input) throw new Error('no file input')
  fireEvent.change(input, { target: { files: [file] } })
}

describe('Composer', () => {
  it('offers Update and Showing Off, and starts on Update', async () => {
    renderComposer()
    const group = await screen.findByRole('group', { name: 'Post type' })
    expect(group).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Update' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Showing Off' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(screen.getByLabelText('Photo (optional)')).toBeInTheDocument()
  })

  it('lists only the update categories, and no group challenge', async () => {
    renderComposer()
    const select = await screen.findByLabelText('Category')
    const options = within(select)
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

  it('shows the Showing Off fields and asks for a photo when that kind is chosen', async () => {
    renderComposer()
    await userEvent.click(await screen.findByRole('button', { name: 'Showing Off' }))
    expect(screen.getByRole('button', { name: 'Showing Off' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByLabelText('Photo')).toBeInTheDocument()
    expect(screen.getByLabelText('Caption (optional)')).toBeInTheDocument()
    expect(screen.getByLabelText('Category')).toHaveDisplayValue('Choose a category')
    expect(
      within(screen.getByLabelText('Category')).getByRole('option', { name: 'Face & Skin' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Post Showing Off' })).toBeInTheDocument()
  })

  it('shows neutral copy only: no ratings, no roast', async () => {
    renderComposer()
    await userEvent.click(await screen.findByRole('button', { name: 'Showing Off' }))
    expect(document.body).not.toHaveTextContent(/rating|rate |roast/i)
  })

  it('asks for text or a photo before an Update can be posted', async () => {
    const { service } = renderComposer()
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'workout')
    await userEvent.click(screen.getByRole('button', { name: 'Post update' }))
    expect(await screen.findByText('Add some text or a photo.')).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('asks for a category before posting', async () => {
    const { service } = renderComposer()
    await userEvent.type(await screen.findByLabelText('What happened'), 'Walked')
    await userEvent.click(screen.getByRole('button', { name: 'Post update' }))
    expect(await screen.findByText('Choose a category.')).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('needs a photo for Showing Off, and says so on the photo field', async () => {
    const { service } = renderComposer()
    await userEvent.click(await screen.findByRole('button', { name: 'Showing Off' }))
    await userEvent.click(screen.getByRole('button', { name: 'Post Showing Off' }))
    expect(await screen.findByText('Showing Off posts need a photo.')).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('rejects a photo that is not JPEG, PNG or WebP before anything is uploaded', async () => {
    const { service } = renderComposer()
    await screen.findByLabelText('Photo (optional)')
    choosePhoto(new File(['gif'], 'loop.gif', { type: 'image/gif' }))
    expect(await screen.findByText('Use a JPEG, PNG or WebP photo.')).toBeInTheDocument()
    expect(screen.getByLabelText('Photo (optional)')).toHaveAttribute('aria-invalid', 'true')
    await userEvent.type(screen.getByLabelText('What happened'), 'Walked')
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'walking')
    await userEvent.click(screen.getByRole('button', { name: 'Post update' }))
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('rejects a photo over 5 MB', async () => {
    const { service } = renderComposer()
    await screen.findByLabelText('Photo (optional)')
    choosePhoto(new File([new Uint8Array(PHOTO_MAX_BYTES + 1)], 'big.jpg', { type: 'image/jpeg' }))
    expect(
      await screen.findByText('That photo is over 5 MB. Choose a smaller one.'),
    ).toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('accepts a valid photo and shows its size, not its file name', async () => {
    renderComposer()
    await screen.findByLabelText('Photo (optional)')
    choosePhoto(jpeg())
    expect(await screen.findByText(/Photo selected, 0\.0 MB\./)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('meal.jpg')
  })

  it('posts an Update with its category, text and no photo', async () => {
    const { service } = renderComposer()
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'workout')
    await userEvent.type(screen.getByLabelText('What happened'), 'Ran 5 km')
    await userEvent.click(screen.getByRole('button', { name: 'Post update' }))
    await waitFor(() =>
      expect(service.createPost).toHaveBeenCalledWith({
        kind: 'update',
        authorId: TEST_USER.id,
        updateCategory: 'workout',
        body: 'Ran 5 km',
        photo: null,
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Posted.')
    expect(screen.getByLabelText('What happened')).toHaveValue('')
  })

  it('posts a Showing Off post with its photo and an optional caption', async () => {
    const { service } = renderComposer()
    await userEvent.click(await screen.findByRole('button', { name: 'Showing Off' }))
    choosePhoto(jpeg())
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'hair')
    await userEvent.type(screen.getByLabelText('Caption (optional)'), 'New cut')
    await userEvent.click(screen.getByRole('button', { name: 'Post Showing Off' }))
    await waitFor(() => expect(service.createPost).toHaveBeenCalledTimes(1))
    const [post] = service.createPost.mock.calls[0] ?? []
    expect(post).toMatchObject({
      kind: 'showing_off',
      authorId: TEST_USER.id,
      showingOffCategory: 'hair',
      body: 'New cut',
    })
    expect(post?.kind === 'showing_off' && post.photo).toBeInstanceOf(File)
  })

  it('shows a safe message when posting fails, never the server text', async () => {
    const service = fakeComposerService()
    service.createPost.mockRejectedValue(
      new AppError('network', { cause: new Error('socket hang up at 10.0.0.1') }),
    )
    renderComposer({ service })
    await userEvent.selectOptions(await screen.findByLabelText('Category'), 'general')
    await userEvent.type(screen.getByLabelText('What happened'), 'Hi')
    await userEvent.click(screen.getByRole('button', { name: 'Post update' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("We couldn't reach the server")
    expect(alert).not.toHaveTextContent(/socket|10\.0\.0\.1/)
    expect(screen.getByLabelText('What happened')).toHaveValue('Hi')
  })

  it('shows the photo upload message as it is, and keeps the text', async () => {
    const service = fakeComposerService()
    service.createPost.mockRejectedValue(
      new AppError('unknown', { message: "The photo couldn't be uploaded. Try again." }),
    )
    renderComposer({ service })
    await userEvent.click(await screen.findByRole('button', { name: 'Showing Off' }))
    choosePhoto(jpeg())
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'outfit')
    await userEvent.click(screen.getByRole('button', { name: 'Post Showing Off' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "The photo couldn't be uploaded. Try again.",
    )
  })

  it('tells a non-member they cannot post, and shows no form', async () => {
    const { service } = renderComposer({ access: ADMIN })
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Only members can post' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Post update' })).not.toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })

  it('shows a neutral notice and calls nothing when Supabase is not configured', async () => {
    const { service } = renderComposer({ isConfigured: false })
    expect(await screen.findByText("Posting isn't available")).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Post type' })).not.toBeInTheDocument()
    expect(service.createPost).not.toHaveBeenCalled()
  })
})
