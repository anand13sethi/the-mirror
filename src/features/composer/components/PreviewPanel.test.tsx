import { QueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProfileServiceContext } from '@/features/profile'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeProfileService } from '@/test/fake-profile-service'
import { TestProviders } from '@/test/TestProviders'
import { PreviewPanel } from './PreviewPanel'

describe('PreviewPanel', () => {
  it('shows the post as the profile name, not the sign-up name or the email', async () => {
    render(
      <TestProviders
        service={new FakeAuthService(TEST_USER)}
        queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ProfileServiceContext value={fakeProfileService({ displayName: 'Dana Renamed' })}>
          <PreviewPanel
            kind="update"
            body="Ran 5k"
            updateCategory="workout"
            showingOffCategory={undefined}
            photoUrl={null}
          />
        </ProfileServiceContext>
      </TestProviders>,
    )
    expect(await screen.findByText('Dana Renamed')).toBeInTheDocument()
    expect(screen.queryByText('Test User')).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(TEST_USER.email)
  })
})
