import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeProfileService } from '@/test/fake-profile-service'
import { TestProviders } from '@/test/TestProviders'
import { ProfileServiceContext } from '../hooks/profile-service-context'
import { DisplayNameForm } from './DisplayNameForm'

vi.mock('sonner', () => ({ toast: vi.fn() }))

function renderForm(onSaved = vi.fn()) {
  const service = fakeProfileService()
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProfileServiceContext value={service}>
        <DisplayNameForm initialName="Dana" onSaved={onSaved} />
      </ProfileServiceContext>
    </TestProviders>,
  )
  return { service, onSaved, user: userEvent.setup() }
}

describe('DisplayNameForm', () => {
  it('will not save an empty name and says why', async () => {
    const { service, onSaved, user } = renderForm()
    const field = screen.getByRole('textbox', { name: 'Display name' })
    await user.clear(field)
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    expect(await screen.findByText('Enter a display name.')).toBeInTheDocument()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(service.updateDisplayName).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it('will not save a name over 40 characters', async () => {
    const { service, user } = renderForm()
    const field = screen.getByRole('textbox', { name: 'Display name' })
    await user.clear(field)
    await user.type(field, 'a'.repeat(41))
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    expect(await screen.findByText('Use 40 characters or fewer.')).toBeInTheDocument()
    expect(service.updateDisplayName).not.toHaveBeenCalled()
  })

  it('calls onSaved after a successful save', async () => {
    const { service, onSaved, user } = renderForm()
    const field = screen.getByRole('textbox', { name: 'Display name' })
    await user.clear(field)
    await user.type(field, 'Dani')
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(service.updateDisplayName).toHaveBeenCalledWith(TEST_USER.id, 'Dani')
  })
})
