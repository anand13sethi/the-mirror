import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '@/app/App'

describe('App', () => {
  // The test environment has no Supabase config, so the guard sends everything to the
  // not-configured card instead of the app.
  it('boots the router and, unconfigured, lands on the sign-in card', async () => {
    window.history.replaceState(null, '', '/')
    render(<App />)
    expect(
      await screen.findByRole('heading', { level: 1, name: /supabase isn.t configured/i }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })
})
