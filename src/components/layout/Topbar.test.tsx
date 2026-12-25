import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ProfileServiceContext } from '@/features/profile'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeProfileService } from '@/test/fake-profile-service'
import { TestProviders } from '@/test/TestProviders'
import { Topbar } from './Topbar'

function renderTopbar(profile = fakeProfileService({ displayName: 'Dana Renamed' })) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProfileServiceContext value={profile}>
        <MemoryRouter>
          <Topbar />
        </MemoryRouter>
      </ProfileServiceContext>
    </TestProviders>,
  )
}

describe('Topbar avatar', () => {
  it('names the person by their profile name, so a rename shows at once', async () => {
    renderTopbar()
    expect(await screen.findByRole('link', { name: 'Your profile, Dana Renamed' })).toBeVisible()
    expect(screen.queryByRole('link', { name: /Test User/ })).not.toBeInTheDocument()
  })

  it('uses the name they signed up with until the profile has loaded, never the email', async () => {
    const profile = fakeProfileService()
    profile.getProfile.mockReturnValue(new Promise(() => {}))
    renderTopbar(profile)
    expect(await screen.findByRole('link', { name: 'Your profile, Test User' })).toBeVisible()
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })
})
